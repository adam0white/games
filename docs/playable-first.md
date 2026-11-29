# Playable first: how to take a game from basic to deep

Use this when a game works but the owner finds it thin, or when a new direction is starting. It has been run on
four games (Cinderhill, Sky Kitchen, Crumbwar, Exile). What each run did and the
fault behind each rule are in `docs/playable-first-runs.md`. This page is the process only.

## What the evidence supports, and what it does not

Shown by the record of the four runs:

1. **A playable build draws out the real target, and a person's play redirects the game faster than anything else.**
   On Cinderhill two days of reviewed spec missed the target; eighty-two minutes after a playable build went live the
   owner named it as six plain nouns. On Sky Kitchen two played shifts showed the star lines were too low and the two
   nights too alike. On Crumbwar bots had measured a real decision, the owner played and called the mode "flat", and
   a rebuild from that one note was live fifty minutes later and was the version the owner kept.
2. **One contested situation is built before the breadth.** Reviewers told not to cut scope asked for one situation
   the player can lose to something that plays by the player's rules. The owner's praise on two games names
   difficulty and a rival.
3. **Scripted players that use the player's own inputs measure whether choices are real.** They set defaults,
   exposed advertised choices as fake, and found a tray that won without moving. They are wrong often: on Sky
   Kitchen the instrument was at fault more often than the game.
4. **Reviewers with one lens each, on other models, find what the builder cannot.** A second look at "fixed" claims
   found two of twelve still open. The strongest signal is two lenses reporting the same fault independently.
5. **Scripted checks that pass do not show that a newcomer can play (one run).** On Exile all 178 lines passed and
   a cold player lost the opening 4 of 4; later 245 passed and a cold player won 1 of 6. The cold players were
   stand-in reviewers, not people. An arm that read the game's state won 10 of 10 throughout.

Not shown:

- That any outside player agrees. Only the two owners have played. On Exile the cold players were stand-in
  reviewers, not people.
- That breadth built before a person played is good. Twice it was reworked after the first play.
- How much of a result came from the builder model, its advisor, inherited work or the owner's own picture of the
  genre. These changed together with the process.

Scripted players and reviewers find defects and measure balance. They do not vote on fun (AGENTS.md). A measured
choice is necessary and it is not enough.

## Entry

- A playable build that records play, or a brief for one. If recording fails, fix it first and read one stored record
  back.
- The practical facts, found in the repo before step 1: where play records are read, the game's test and phone-check
  commands, the screen sizes it supports, how a change reaches the live page (AGENTS.md and
  `experiments/kit/README.md` hold these for this repo).
- Standing approval to merge and deploy the game's own folder. Without it the loop runs as far as an open pull
  request, and each report says what is waiting on a merge.
- The owner's target in the owner's words. If you only have adjectives ("ambitious", "more fun"), go to step 1. If the
  owner does not answer and there is no recorded play, write your own target rows, mark each "provisional, builder's",
  and carry on; replace them when the owner or a record speaks. If there are records and no words, write the rows from
  what the records show and mark them the same way.
- One thread that owns the game, named in the launch prompt. If an earlier thread worked on the game, it writes a
  handoff note into the game's repository and stops before the new thread builds.
- Reviewers on at least two other model families, each with its own lens (see Reviews).
- The strongest available model on the hard core of the game. It may build directly or coordinate another builder
  (see Roles). Say which model built what, so the next trace can tell process from model.
- A notes file for the game (`experiments/<slug>/NOTES.md`) with a "tried and dropped" section.
- `docs/design/principles.md` read once. Its rules are slice checks in step 5.

## The loop

**1. Get the target as things the player does.** If a playable build exists, that is the build to ask about; read
its records (step 2) first. If none exists, ship the smallest playable build that shows your reading of the brief,
even a rough one. Ask what is missing. Write the answer down verbatim. Turn each word into a row: what the
player decides, what the game must do for that decision to matter, what the current build does. That table is the
first section of the design and the rubric for every later review. Treat a reviewed spec as background, never as the
ceiling.

**2. Read the actual play.** Before designing, read the owner's and any outside records: short exits, long sessions,
a loss, a win, which options were used and which never. Say what happened before saying why. Design from those
facts, not from the feature list. Write an anonymised digest that reviewers and a blind designer can be given (no names, no times of day, players as
letters); keep the records and the digest out of the repository.

**3. Write the design in an hour, then ask what to build first.** Send it to reviewers on different models with the
owner's words and one instruction: do not recommend cutting scope; say which choices are fake and what must be proven
first. At the same time give a blind designer only the premise, the constraints and the digest, and compare its core
with yours; where they differ, send both to a red team as A and B under neutral names. Take the point at least two
make. If they agree on nothing, build the smallest thing any of them asked to see proven. Correct your plan where you
announced it.

**4. Build one complete situation.** An opening action, feedback, a choice with a cost, pressure, and an outcome the
player can lose. Name two plans that should each win somewhere. If the game has an opponent, the opponent issues the
same inputs a player can. If it has none, or its enemy is not a peer (waves, a raid, a clock), write a scripted player with adjustable
skill, or a solver, that drives the same inputs, and treat the enemy as pressure to be measured. Keep the old build reachable. Send the owner the link and one specific question as soon as the situation
can be judged.

**5. Slice.** Each slice adds to the weakest row of the target table and nothing else; the wildcard below is the one
exception. A round is the slices between two stop-adding passes (step 7), usually three or four. For each slice:

- write the pass line in the notes before the trial: only lines that could fail, in numbers, pixels and screen sizes
  by name (here: 320 by 568, 390 by 844, 768 by 1024 and 1280 by 720 unless the game says otherwise). A ten-minute
  staging to see whether an idea fits the screen at all may come before the line; it is not a trial and settles
  nothing else. If the slice creates and removes objects during play, add a resource line (counts level from the
  first round to the third); for a choice where each plan should win somewhere, do not write "the other plan wins
  at most 3 of 10": a builder meets it as 10 against 0, and the choice becomes a lookup. Write a band: the plan that
  does not fit wins 3 to 7 of 10. A band in the bots is not a cost the player feels: on Exile cold players felt no
  cost at 10 of 10 against 5 of 10. Make the cost visible where the result is shown, for example a result line that
  names what the other choice would have given (one run; whether newcomers notice it is not shown);
- check the slice against the principles: every scalar that difficulty touches reads the game's one gradient
  (`experiments/kit/curve.js`) and has a floor in human units, tested far past the top rank; a handicap such as input
  lag ships only with a visible cause; relief from an upgrade is measured at the high end, where it is wanted; any
  choice that could go more than one way (a look, a pace, a control scheme, a difficulty) is a setting through
  `experiments/kit/settings.js` with a recorded default, not a query parameter and not a question to the owner;
- build and run the game's tests;
- look at one screenshot of anything new on screen yourself before any outside read;
- measure (step 6);
- when the pull request opens, start the reviews (see Reviews): one adversarial code review, and, if a screen changed,
  one cold read by someone who has not seen your intent;
- for anything that depends on the screen's shape, stage every common size, and each size arriving from the other
  shape (a turned phone, a resized window). A switch with two edges is checked against both edges;
- for anything that opens over live play (a sheet, a menu, a mini-game), run the edges through the real client at the
  smallest phone size and in the longest language: pause while it is open, the round ending while it is open, its
  target leaving while it is open, and the opening tap itself. For anything animated, also pause, quit and change its
  setting in the middle of the animation;
- merge when the reviews have been read and their findings fixed or written down, not when the checks turn green;
  after the fixes, run the closure check (see Reviews); then confirm the change on the live page by fetching the live
  file;
- keep the scripts that produced the evidence in the game's folder, so the next slice can rerun them;
- write the numbers, the decision and anything dropped to the notes file;
- post one short status line that says what no person has played.

One slice in each round is a wildcard: an idea from a reviewer, a neighbouring game or the builder that
nobody asked for. It gets a pass line like any other, and ships as a setting or a trial page so it can be read in
the records and removed cleanly.

**6. Measure each choice against doing neither.** Run option A, option B and neither on the same seeds, in both seats
if the game has two, to the same end point. Record intermediate state (stock, population, time to first payoff), not
only who won. A choice is real when changing the action changes an outcome or a material intermediate state, and the
player can see the difference. Then prove the measurement can fail: switch the effect off (`--off`), or use a known
bad layout, and check the number moves. Count the chance for the effect before the off switch is tested, and the
payout after it; the off run must show chances above zero and payout at zero. A counter that is only incremented
inside the gate reads zero when off by construction. (Exile wrote this pattern twice in one run, in two features.) Read one odd run end to end. If the bot never issued the order the choice
needs, fix the bot before tuning the game. A run must be repeatable from a seed before any number from it is
written down; if it is not, making it so is the first slice.

The instrument fails more often than the game. Checks on the scripted player itself:

- Before setting any target from it, time the same actions in the real client and compare. Fix the model until they
  agree.
- As soon as a person's records exist, bracket the scripted player's skill against them, and re-measure every target
  that leaned on it. One or two sessions set nothing tighter than a quartile.
- Run a player that does nothing, and one that does one thing and stops, through the real client, at every rank or
  difficulty the game has, not a sample. The first must lose and the second must earn no reward.
- Before calling an action flat or strong, compare the scripted trigger with using the action at random. If random
  does better, the trigger is wrong.
- Make the script pay what the client makes a person pay: the seconds an action takes, and anything that keeps
  running while a menu is open.
- Measure a new mode or option at the lowest rank where it opens and at the highest, not only in the middle.
- Before reading a stuck walk as a game fault, play that step by hand or check the script's input against the
  control's rule (a tap where a person holds, a card that needs dismissing).
- Keep one arm that sees only the screen: it drives the real client with real keys and touch events, acts only on
  a prompt that has been painted for at least 500 ms, steers relative to the camera, and never reads the game's
  state or timers. Bracket it against cold players on the same build as soon as there are any. On Exile it lost where
  the arm that read state said 10 of 10, and on the same build it agreed with the cold player (5 of 5 in every
  group against 6 of 6). Its misses had a different cause from the cold player's, and it needed two fixes of its
  own, so read its odd runs like any other (one run).
- An input the script sends on the game's own event (a block fired on an aim event in the play record) tests the
  input path. It does not test whether a person sees the cue. Report its timing as information, not as a pass line.
- A pass line must not depend on one run of an outcome that happens about half the time. Check the outcome that
  occurred, or pin a seed whose outcome is written down. (On Exile one run of the off-advice choice failed three lines
  on a sound build; one run.)
- When a line returns the measurement's "not found" value (such as -1) on a build that did not change, it is an
  instrument flake, not a regression. Compare with the earlier run of the identical build before touching the game
  (one run).

Write the pass line before running a trial: which player should gain, which should not, and by how much. A trial that
misses its line gets the one retune of the stop rules and is then removed. The one exception: the builder may keep it
for a reason the line did not measure (variety, a look), with the miss and that reason written next to the result and
in the report. For each candidate, say whether each part of the line could have failed; a part that is true by
construction is not evidence. After adding an assert or a check, break the thing it guards once and watch it fail;
after a scripted edit, check the text it was meant to change existed. Run these checks on every new mode, not only
the first.

**7. Every third or fourth slice, stop adding.** Read the play records first: a person's session outranks any outside
read. List every choice the game advertises (actions, modes, purchases; not settings). Measure each. Fix or remove any
that one side always wins before adding another. Decide every gate a reviewer set that has not been met: meet it, or
park it in the notes with the condition that reopens it. Then give the whole journey as it is live, in order, to
outside readers at one phone size and one wide size, and a set of shots of one sitting to an outside art director
(see Reviews); fix what they report in order of how many readers hit it, first screens first.

**8. Taste choices are settings.** A question about what the owner felt while playing is always allowed, one at a
time. A decision goes to the owner only when it is a structure choice, as two to four options with a
recommendation; keep building on the recommendation. Read the owner's preference among settings from the records
(`scripts/lab-mine.mjs` prints the Settings table) before asking.

**9. Cold first play, alongside the build.** Capture the real first screen, first input, a refused input, first
success, the first real choice and the end screen at phone size. Give them to a reviewer with no context and ask what
they would do, what each cost is, and what just happened. Then have a reviewer drive the same first situation through
the real client in a browser. This check does not block new features (owner, 2026-11-28). On Exile the coordinator still held the release of a
changed opening until a cold player could win it, and for 0.7 deployed the exact build that player tested; that is one
run's practice, not an owner rule. Run it after the first
complete situation and again every few slices; put each control, cost and progress finding in the notes file with a
date, and fix the oldest ones in the next stop-adding pass, rechecking on the same screen.

**10. A person plays, early and often.** Agents cannot pass this gate. State the human gate in numbers before asking
(Cinderhill's: four of five fresh phone players finish the first chapter without help, each giving at least five
orders, and finishing by waiting does not count). The owner decides whether the gate is met. Until a person has played, every report says so.

Work nobody has played is a guess, however well measured. So order the work to shorten the wait for a person:

- the first complete situation goes to the owner with one question before any breadth is built on it;
- when a note from a person arrives, it outranks the plan: turn it around the same hour if the builder can, and say
  in the reply what was built from which sentence;
- when three slices have been built on a situation no person has played, the next slice is not more mechanics on
  that situation. Spend it on a cold read, a looks pass, a stop-adding pass, a different row of the table, or a
  wildcard. (This cap is the coordinator's reading of two runs, not an owner rule.)

## Roles: a coordinator and a builder

One session can do everything. When the strongest model coordinates and another model builds in a sandbox, the
coordinator's thread owns the game and its outcome, and the builder owns the design and the code. Split the work by
what each side can run:

| The coordinator | The builder |
|---|---|
| Reads the play records and writes the digest | Designs, builds, fixes and measures in-process |
| Writes each brief; names the pass line's owner question | Writes pass lines, notes, tests and the measuring scripts |
| Runs every check that needs a real runtime: browsers, sockets, a compiled build, the live page | Lists the exact commands it could not run |
| Starts reviewers, reads their reports, checks each finding | Verifies and fixes findings with failing-first tests |
| Git, pull requests, merges, deploys, cleanup | Leaves changes in the working tree |
| Overrides rarely, and writes down each override | Makes the design calls, from the reviews |

Rules that each cost a round trip to learn:

- **Start with a ten-minute smoke brief.** Ask the builder what executes in its sandbox (a port, a browser, the
  compiler, the engine) and what the fastest honest check is that it can run itself. Give it that check before the
  first real brief. Everything it cannot run is the coordinator's to run after every round.
- **"Verified" names its evidence.** Every brief says: for each claim, say whether you ran it in-process, ran it in
  the real runtime, or inferred it; list the commands the coordinator must run. A report that says "verified" for
  something the sandbox cannot run is read as "unverified".
- **Name the forbidden paths in every brief**: shared configuration, lockfiles, other games, anything that starts the
  slow checks.
- **A brief carries the owner's words verbatim, the files to read first, the hard limits, this run's scope, and the
  shape of the report** (word limit, numbers, test results, commands for the coordinator, one owner question with
  options and a recommendation, and what it would do next unasked).
- **Run builders and reviewers from one script that logs start, end, model and exit code to a private log**, and
  keep briefs and reports beside it, outside the repository. The log is what the next trace reads.
- **Run the loop detached from the coordinator's session.** Start the script with `nohup`; it runs build, compile,
  checks and commit for each iteration, writes a marker when a round ends, and stops when a STOP file appears.
  Keep a state file that says what is running and what to do on each wake, and schedule a self-check that reads
  the log and restarts the script if it died. On Exile a session ended after round 1 and nothing ran for eight
  hours. A loop that runs unattended does not lift the cap in step 10: after three slices on a situation no
  person has played, the brief turns to a different kind of slice.
- **The builder writes and keeps the check script; the coordinator's script runs it.** The brief fixes the shape:
  plain shell around the game's measure and bot tools, a time limit, a PASS or FAIL table on stdout, and
  screenshots at the named sizes. Each iteration starts by reading the last results and fixing failures first.
- **Stop on a failed builder or build (one run).** If the builder exits early (a crash, a usage limit), save its
  partial diff and stop the round; do not compile and go on. If an engine build fails, keep its log and stop; do not
  run checks on the previous player.
- **When the builder hits its usage limit, a second builder of another make continues on the same brief (one
  run).** Give it a short note on top of the brief: the partial diff, the error and the last good results. When the
  first builder returns, its first iteration reviews the second builder's commits before adding anything (on Exile:
  most confirmed, six corrected, two reverted).
- **Detect a usage-limit stop only when the builder's report is empty or tiny.** On Exile a search of the builder's
  log for the limit message matched twice on healthy rounds, because the builder had read the pipeline script and
  the message was in it (one run).
- **One process at a time on anything that cannot be shared** (an engine's project folder, a deploy). Fixes to an
  open pull request can run in a second clone while the next slice is built in the first.
- **Let the builder go past the brief.** Say so in the brief. Record what it added unasked.
- **Pin everything to a build.** Each review, measurement and link sent to a person names the commit or the build
  version it was made on. The game shows its version on screen and in its play records. Each check confirms the
  build it ran is the one just made (a build id in the build log, the package and the running player). On Exile a
  failed macOS build left 62 native lines passing on the previous player (one run).
- **The way back is a revert.** If the live check after a deploy fails, revert the merge and deploy that; do not fix
  forward on the live page.

## Reviews

Give each reviewer one lens, and no two the same. Keep reviewers blind by leaving things out, not by asking them to
ignore things. Give each a role, an exact word limit, numbered questions, "no praise", and, for a reviewer that reads a
repository, "only read files". If a model you planned on is unavailable, give its lens to another and say so in
the report; do not wait for it.

| Lens | Sees | When |
|---|---|---|
| Blind design | Premise, constraints, play digest. No spec, no repo | Step 3 |
| Depth (red team) | The design or the notes, the owner's words | Step 3, then each new mode |
| Adversarial code | The diff | Each pull request, when it opens |
| Closure | One stand-in per earlier lens, not on the builder's model: that reviewer's report, the new build, diff and shots | After each round of fixes; GO or NO-GO |
| Cold read | Screenshots under neutral names, no intent | Each pull request that changes a screen |
| Cold play | The real client, driven in a browser | Step 9 |
| Look (art director) | Shots of one sitting, no context | Step 7 |
| Wildcard | A contact sheet and the target table | Once a round |

Two lenses reporting the same fault independently puts it at the top of the next slice (the stop rule about
reviewers repeating themselves applies only after a fix has been tried). Check each finding against
the code or the build before acting on it. Do not commit raw reviewer output; record what was found and what changed.

For an outside read of a screenshot: copy the files to neutral names, shuffle them, send one image in each request
when the question is "which is this", include every option, and keep the same reader on the same shot across rounds.
When a second read disagrees with the first, check whether the image changed or only the reader.

Prompts that worked:

- **Blind design.** "Give the whole design as your final message."
- **Depth.** "Earlier reviews narrowed the design too far, so do not recommend cutting scope. Which choices are fake:
  dominated options, forks where one side is obviously better, building decisions with one right answer, dilemmas
  with no real cost? Name each and propose a fix."
- **Score.** The code, the notes and the owner's words verbatim. "Score the current build 0 to 10 on each item. For
  the lowest two, say what the player would have to be able to do for the score to rise by three."
- **Adversarial code.** "Hunt for real bugs only: determinism breaks, save and load mismatches, states the player
  cannot leave, exploits. At most twelve findings ranked by severity, each with file, line, the failing scenario and
  a fix."
- **Closure.** One stand-in for each earlier reviewer, with the same lens, given that reviewer's findings numbered
  and the new build, diff or shots. "For each finding say FIXED, PARTLY or NOT FIXED, with the line, the shot or the
  scenario that shows it. Then list any new fault the fixes introduced. End with GO or NO-GO and what would turn a
  NO-GO into GO." A round is closed when each stand-in says GO or its open items are in the next brief. A cold-play
  stand-in plays the new build, not the old report. Then the builder confirms or corrects each stand-in's claims
  against the code and the results; on Exile it caught a stand-in counting sacks as wins. (Exile closed every lens
  after rounds 2 and 6, and only cold play after rounds 3 and 4; one run.)
- **Contact sheet.** Nine frames of the first minute. "Say what you think the game is and what you would do first.
  Then list, most damaging first, the ten things that make it look like a prototype, each with a concrete fix."
- **Look.** Shots of one sitting. "You are the art director. Rank the defects, most damaging first, each with the
  screen, what is wrong and a concrete fix. Then one bold idea."
- **Wildcard.** "What would make a stranger say 'wow' in the first minute? Three ideas the current design would never
  reach by small steps, each small enough to try in a day."
- **Blind fork.** A text brief that states a design question in neutral words, with no files and without the
  builder's preference, sent to two models at once.

## Stop rules

- A mechanic that measures flat gets one bounded retune: one change, decided before the rerun. If it is still flat,
  remove it and record the numbers and the diff's location (step 6 names the one exception).
- Three failed trials on one question parks it until a person's game can be read. Asking a different question about
  the same thing (why did the retunes fail?) is a new question; moving the same number again is not.
- When reviewers repeat themselves on one row after a fix has been tried, move to the next weakest row.
- After the fixes for a code NO-GO, one code re-close is worth running. Stop reviewing when the remaining findings are
  not regressions a new player hits; write them down and release (Exile, one run: the re-close found one narrow
  regression, and after its fix the release went ahead).
- When a bot result and a person disagree, check they played the same situation, then believe the person.
- A claim that later measures false is corrected in the notes and in the message where it was made.

## Launch prompt

Fill the brackets and hand this to the thread that will own the game.

> You are the one thread that owns **[game]**; say so in your first report. Own it until **[named person or
> audience]** shows **[acceptance behaviour, in numbers]**. Read **[current build, notes file, play records, earlier
> decisions, any handoff note]** first. Keep **[what players already value]**. The owner's target, in the owner's
> words: **[verbatim]**. The current spec is background, not a ceiling. Keep the existing build reachable while you
> test a different direction.
>
> Follow `docs/playable-first.md`. Start with one complete situation in which **[decision]** changes **[outcome]**,
> playable from first input to result, with pressure that can beat the player. Send the first link as soon as that
> situation can be judged, and ask one specific question.
>
> You may merge and deploy **[folder]** without asking. Ship taste choices as settings with a recorded default.
> Decide technical questions yourself. Ask the owner only for structure choices, as two to four options with your
> recommendation, and keep building on it.
>
> Before every slice, write its pass line. After every slice: measure the choice against its alternative and against
> doing neither; get one adversarial code review and one outside read from models other than your own, each with its
> own lens, read both before you merge, and have "fixed" claims checked by a second reader; write numbers and dropped
> ideas to the notes file; keep the scripts behind your evidence in the game's folder. Every few slices stop adding
> and measure what is already there. Run the cold first-play check alongside the build. Include one wildcard a round.
> When a person's note arrives, it outranks your plan. In every report, separate what was built, what bots measured,
> what the owner played and what an outside person played. Correct disproved claims where you made them.

If you coordinate another builder, each brief to it has this shape:

> You are the one builder for **[game]**. A coordinator handles git, pull requests, deploys and every check
> your sandbox cannot run. Do not commit. **[Owner's words, verbatim.]** Read first: **[files]**. Hard limits:
> **[forbidden paths; contracts such as storage keys, wire format, languages]**. This run: **[scope, numbered]**. You
> may go past this brief where it serves the owner's words; say what you added. Report in under **[N]** words: what
> you built, numbers, test results, for each claim whether you ran it in-process, ran it in the real runtime or inferred it, the exact commands
> the coordinator must run, one owner question with options and your recommendation, and what you would do next.

## Follow-ups this process asks for

- A `measure.mjs` per game with one shape: `node experiments/<slug>/measure.mjs <question> [seeds]`, printing
  per-side intermediate state at a fixed tick and wins, with a `--off` switch that disables the effect under test.
  Sky Kitchen and Crumbwar have one.
- A shared first-minute capture script in `experiments/kit/check/` that writes the contact sheet for step 9. Sky
  Kitchen's `walks/journey.mjs` header is the nearest thing.
- A worked example for a compiled game, where the real client is a build that takes minutes. The fourth run's
  pipeline (builder, compile, engine builds, the builder's check script, commit, next iteration) is the shape; a
  copy without private paths belongs in `experiments/kit/` or the game's repository, with the pipeline fixes the
  run found (stop on a failed build, keep engine logs, check build ids, detect a usage limit only on an empty report).
