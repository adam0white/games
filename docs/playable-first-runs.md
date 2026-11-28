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

## Fourth run: Exile (started 2026-11-28)

A compiled game (a Unity project in its own repository, served here as build output), again as a coordinator with a
sandboxed builder. This section is filled in as the run goes.
