# Intern to CEO

## Build 2.4.0 unlock ladder

| Chapter | Practice by hand | What opens | Default |
| --- | --- | --- | --- |
| 2, Workshop | Complete 3 paid purchases in Grow. | The **Buy the next thing** helper buys the offer shown on its card. The card ranks affordable upgrades by pace gained per unit of cost. | On once earned |
| 3, Business | Complete 3 paid purchases through the suggestion helper, then reach Business. | **Inez** can buy an affordable suggested upgrade. She tries one purchase on enable and one when a delivery or a hand fit pays into the purse. | Off |
| 3, Business | Make 2 valid manual crew assignments. | **Jo** sends an unassigned crew or a crew finished at its district. She prefers the least staffed open district and breaks ties by distance, then district order. A crew waiting for bench work stays put. | On once earned |
| 4, Company | Accurately read and correctly judge 3 fresh samples from the same workshop. A justified reset can confirm several readings together. | **Ravi** earns that workshop's seal. He takes routine readings through the same tray and gauge rules, learns the demonstrated reason to sample or watch, and asks the player to reset or change a check. | On at each sealed workshop |

Options can disable each earned helper. The save records successful practice and Ravi's learned rule. A legacy
purchase could have come from Grow or the helper, so one paid upgrade is evidence to preserve access to the old
button. Existing town saves retain dispatch. Old Company readings did not preserve the accuracy and judgment
needed for a seal. They keep their chart history and train from their next manual reading.

Each handoff has three cards. The first records the player's completed work, the second names who takes over, and
the third gives the next job. A new run opens with one card. A returning run without chapter history gets one card
for its current chapter. Options replays the account from the numbers actually saved. During play the goal shows
the next action, its purpose and progress toward handoff.

## Growth design (round 2)

Owner, 2026-12-02, after playing: "Intern to CEO is similarly a good start. It should grow to be a great idle game, though make it bigger than just that." Earlier, on the idea: move up through “hired/trained subagents”; the first prestige is to “let your apprentice handle an entire repair by themselves”. He wants the people, methods, parts and relationships kept, a reason to return to the bench, reuse worthwhile in itself, and an observable cause for every result.

What his play showed: the first handoff came after 24 seconds; the bench then became a three-button tap loop between order timers of about a minute; a second sitting was seven minutes of waiting and never reached the second handoff. So the hands-on task had no depth once learned, the wait had nothing to watch or decide, and nothing visibly grew.

### Target rows (provisional, builder's)

| His word | What the player decides or watches | Round 1 | Round 2 (this build) |
|---|---|---|---|
| A great idle game | A street, then a town, fills house by house while benches cycle every few seconds. A fixed header shows lit houses, rate, coins, recovered parts and trust. There is always a next purchase, and two currencies that pull against each other. | Two order buttons and a 60 s timer | Layers 1 and 2 |
| No bored clicking | The bench is an aim, not a tap: each unit has its own mark, a test off the mark is a visible miss that earns nothing and locks the bench for 2 s, and the result is a number from 40 to 100 that the apprentice copies. | Tap loop worked | All layers |
| Keep people, methods, parts, relationships | Mina has a trait, a habit that comes from how she was coached, a standard per shape copied from the player's hands, and lessons she has finished. Fixtures are built from recovered parts. Trust opens districts. All of it is on her card and in the ending. | Names and a count | Mina deep, Jo light, later leads by name, trait and choice |
| Bigger than just that | A map that fills, and an organisation the player diagnoses. Houses a crew cannot do are flagged on the map and wait; the player finds out why (a shape taught roughly, a wrinkle nobody showed them, no gauge) and fixes the cause. Each handoff changes the verb: do, coach, tune one shop, route crews across a town, then commission. | Seven layers with one screen shape | Layers 0 to 2 differ; 3 to 6 keep the commission rules |
| A reason to return to the bench | Each layer adds one variable to the same gesture (spring-back at the workshop, fine tolerance in the town). Flagged houses can only be cleared by the player until the lead has had enough lessons, after which she clears the rest herself. | Shaved seconds | Layers 1 and 2; later layers keep the time saving, now only for a real fit |
| An ending, and after | The ending reads back what was built: who was taught what and how well, fixtures, parts recovered, houses lit, flights. Charters after the ending are next round. | Ledger | Ledger plus the read-back |
| Long enough to be a game | First handoff between 50 and 120 seconds and never under 30 (build 2.1; it was 1.5 to 3 minutes and 60 seconds); a decision about every 25 seconds up to minute ten (measured: 26 to 28 s); offline work that stops at the edge of the map and waits. | 21 minutes scripted | 24 minutes scripted (measured); one to three hours needs layers 3 to 6 rebuilt |

### The loop after the first handoff

1. Watch: every bench shows its own cycle (3 to 10 seconds). A finished unit lights a house, pays coins, and under the reuse method banks a recovered part.
2. Spend: coins hire hands (and, in the town, whole crews); recovered parts build fixtures. The method (reuse or buy new) decides which currency arrives.
3. Diagnose: flagged houses stay dark on the map with the reason. Open the bench for one, or build the gauge, or leave them for later. Nothing is thrown away and nothing times out.
4. Hand over when the map is full. The game never promotes anyone by itself.

### What grows

Lit places (60 in the street, 1,440 across eight town districts), benches (1 to 5 per crew: four hires, each followed by a training that brings the new hand to full speed), crews (1 to 4), fixtures (jig 0 to 9, gauge 0 to 2), Mina's standard per shape (40 to 100), her lessons per wrinkle (0 to 6), trust, and the count of parts recovered. All prices are whole numbers from tables; the rules use no floating-point powers, so a phone and the scripted players agree to the millisecond.

### The choice set, and why none is dominated

Build 2.1 changed what several rows trade; the section after this table and NOTES.md hold the current numbers.

| Choice | One side | The other side |
|---|---|---|
| Method: reuse or buy new | Reuse: 9 s base, the full fee and 1 recovered part a unit | Buy: 6 s base, 1 coin less a unit, finer work (+6 quality), no parts |
| Coins: hands or crews | A hand is one more bench in every crew | A crew can open another district |
| Parts: jig or gauge | Jig: nine levels, each 4 to 8% faster (half the time at level 9), 1 quality lost a level | Gauge: crews can do a wrinkle untaught, at one and a half times the time and 15 lower quality |
| Flagged houses: bench or gauge | Bench: free, needs the player's aim, teaches the lead for good | Gauge: costs parts, needs no attention |
| Town policy: locals or large orders | Locals: double trust, so districts open sooner | Large orders: 1 more coin a unit and 12% quicker |
| Coaching Mina's second try | Let it stand: she works 8% faster for good, at 10 lower quality | Nudge it exact: her standard rises and she double-checks (+5 quality, usual speed) |

Each row is measured in `bots.mjs` as A, B and neither on the same seeds, with a band written in NOTES.md before the run.

### Build 2.1: the bench in the town, and choices that trade

The numbers and the before and after are in NOTES.md. The design in short:

- **Crews are not the player.** Each crew has a tolerance (how close it works, of 100) and its own lessons. Some of what a crew makes does not work and comes back. The cause can be read at the bench from where the gauge stands: just outside the band (the crew's tolerance), high (the worn jig), never set (the hurried test Mina learned if her near miss was trusted).
- **The player's hand changes what crews can do.** Putting a tolerance return right moves that crew halfway to the fit made, for good. A wrinkle lesson teaches every crew standing in that district. A hand unit pays no coins, so the bench never out-earns delegation.
- **Each choice has a right and a wrong situation,** and the page says which: the jig is faster, looser and wears (truing it cuts returns and keeps trust; it does not save time); the gauge fixture is for a player who will not teach; recovered parts lose their use when the last jig is built (switch to new parts); two crews in one district share lessons and need fewer bench visits, one crew a district has about half as many units come back (time does not separate them); locals bring trust (districts sooner, hires cheaper), large orders bring coins and pace; coins buy one more hand per crew late.
- **Coaching lasts.** The button for Mina's near miss says before the tap what either answer does from then on.

### How the bench deepens

| Layer | Variable added | Band on a 0 to 100 gauge |
|---|---|---|
| Bench | Read the mark for this unit and set it | ±12 works (quality 100 − 5 a unit off), ±4 is precise |
| Workshop | Spring-back: the piece settles back by a stated amount when tested, so over-set by that much | ±12 after settling |
| Town | Fine work: the band is halved | ±6 works (100 − 10 a unit off), ±2 is precise |
| Later layers | Both at once on rush jobs | ±6 after settling |

A precise fit by hand (quality 80 or more) is worth two lessons, a working fit one. Six lessons on a wrinkle and the lead does those places herself, including the ones already flagged.

### The second structure

The map is the game board the idle loop fills. In the street every house is drawn, lights when done, and shows a flag when set aside. In the town eight districts differ by size, pay, wrinkles and the trust needed to open early (a district also opens when every district before it is finished, so trust can never dead-end a run); at most two crews work a district, and moving a crew costs a six-second walk. The diagnosis is always the same question, "why is this house still dark?", with a different answer at each layer.

### Apprentices as characters

Mina: steady (she does what she was shown; the trait is a name this round and changes no number). Her standard for each shape is the best the player showed her. Her habit (confident, careful or wary) comes from the two coached repairs before her solo. Her lines quote those facts. Jo: quick on his feet (crews walk in half the time); his lines follow the policy the player ran. Inez, Ravi, Ada and Nico keep their roles, gain a trait in name, and speak from the commission choices.

### Whole-run shape

| Part | Scripted sensible player | What the player does |
|---|---|---|
| Bench | 1.5 to 3 min | Four repairs by hand, two coached, one witnessed solo |
| Workshop (street of 60) | 1.6 to 4.2 min | Tune one shop |
| Town (1,440 places) | 4.2 to 11.6 min | Route crews, pick a policy, teach fine work |
| Company to Planets | 11.6 to 24.3 min | Round 1 commission rules, with real bench fits for rush jobs |

Layers 3 to 6 are carried, not rebuilt. They run on the frozen round 1 rules (`sim-v1.js`) inside the new save. Old saves on `intern:run:v1` are read, never written, and continue from the same chapter.

### First slice and its pass lines

The bench, the coached handoff and the workshop. Pass lines (the full list with results is in NOTES.md):

- A test with the gauge untouched is a miss for every unit and seed; a tap-only player earns nothing at any layer.
- No player reaches the first handoff before 30 simulated seconds; the sensible player reaches it between 50 and 120 (build 2.1; 60 and 90 to 180 before).
- From the first handoff to minute ten the sensible player's longest gap between decisions is 30 seconds or less (the brief's figure is about 25; measured 26 to 28).
- An idle player after the first handoff cannot finish the street: its flagged houses wait for a decision.
- Ten years away changes no setting, loses no counter and makes no decision; one long advance equals the same time in slices.

---

### Build 2.2.0 (round 3 part 1): the first fifteen minutes

A first-time player stopped in the town; the owner never reached the second handoff. Part 1 changes no chapter's verb. It removes the chores around the verbs: crews route themselves (one routing question is left, for the crew just taught), truing the jig is hand work at the bench, both watches and the solo can be skipped, every purchase states its target and its before and after, and a standing strip under the main action always shows the next unlock, the crews and one suggested purchase. On the page, the words sit above a spring and the controls sit at the bottom, so a quote never moves a control. A bench lesson is recorded where it was given, and the strip and the map show it. Pass lines, results and every band that moved are in NOTES.md.

## Chapter 4, the Company: design (written in round 3; built in round 4 as build 2.3.0)

Status: built. The section below is the design as written before any trial. "As built" lists where the build differs and why; NOTES.md (Build 2.3.0) has the measured bands.

### As built (2.3.0): what differs from the design below

- **Wear is a step, not a slide.** A workshop's centre moves by a fixed amount each time it has made a fixed number of units (7 units of offset per 170 to 260 made), not continuously. With a continuous slide every policy finished in about 9 minutes and doing nothing finished in 12.
- **The workshop's own check has an error** (`eye`, 1 to 3 units). Without it one band (12) was best everywhere and the band buttons were not a decision.
- **Costs.** A unit that comes back costs the workshop 4 units' time; a unit its own check catches costs 1. A reset stops the workshop for 15 s. Without the stop, a bot that corrects on every reading is not slower than one that waits for three (NOTES, "The tamper result"): one correction from one reading does leave a workshop that was on its mark worse, but over a run that loss did not show in the time to the goal.
- **Goal** 2,100 good units (design: 2,400). Rates 2.2, 1.76 and 1.32 attempted a second.
- **Reading.** The gauge starts at the low end and a reading needs the gauge moved: a tap is never a reading.
- **The subject is said plainly.** A correction from one reading is offered, and the bench shows what it may be off by after 1, 2 and 3 readings (spread over the root of the count). Jo says in her own words what one reading is worth. No term of art is in player text.
- **The first minute.** Built: with no press the count on the goal bar climbs at about five a second and each row shows its own rate; Jo names the first decision at 20 s (or in the first second back, for a player who left), once. Not built: villages lighting on a map. On a phone under 800 px tall the Line tab hides the picture, so the acceleration is shown by the numbers only.
- **Away.** No centre moves while the player is away. Only a workshop whose centre was set from readings (since its last change of method) keeps delivering, and the count stops one second short of the next change of method and of the goal. Whether a gap was "away" is decided in save.js (`clock`, a gap over 5 s; the design said half a minute), where check.mjs runs it. A second played at the page is saved as it is played, so a reload never replays it as time away.
- **Saves.** Run key `intern:run:v3`, state `v: 3` with `co` (the line) and `coT`. v2 and v1 are read once and never written. A v2 save inside old chapter 4 keeps `late` and finishes on the frozen rules. At the Company's handoff the frozen rules are started at chapter 5 by their own `handoff`.
- **Screen.** Three workshops fit 320 x 568 with the picture hidden on the Line tab. The county map with comebacks returning was not built: the Company keeps the round 1 picture. Each row has two band steps (tighter, looser) with the rate and comebacks that band would give, and "Pull a sample".
- **Not built:** an away note for the Company; the county map and its red comeback marks. The map was cut ahead of the design's own cut order (third workshop, then the second change of method), which kept both: the rows' comebacks in 100 carry what the red marks were for.

### The verb

Bench: your hands. Street: teaching one person. Town: sending crews. **Company: setting how work is checked.** The player no longer sends anyone. Jo runs the town and the screen shows it running. The player runs the line: three workshops ship units to the towns around, and the player decides what is sampled, reads samples at the bench, and gives each workshop a standard to work to.

### The model

- **Three workshops**, each with a method carried from the run (the first works the way the player's hands taught Mina, the second on the jig, the third on the gauge fixture). A workshop makes units at a rate (start: 2.0, 1.6 and 1.2 a second). Each unit lands at an offset from the mark, drawn from the workshop's centre and spread (start: spreads 3, 5 and 7 gauge units; the first workshop's spread comes from the standard Mina ended on). The centre drifts with the work, not with the clock: 0.01 to 0.03 gauge units for each unit the workshop makes (about 0.02 to 0.05 a second at the starting rates), up to a cap, the way a jig wears. While the player is away (the page's existing away rule: a gap over half a minute) the drift is held where it was: units are still made and counted at the rate the player left, and no centre moves. NOTES records why: a tolerance that drifts while the player is away was dropped in round 2 because it charges absence. The customer's band is the same ±12 as the player's bench.
- **A standard** is two numbers the player sets for one workshop: a correction of the centre, and a band (4, 8, 12 or 16; start: none). The workshop checks every unit against its band and reworks the ones outside it, which costs it that unit's time again. A unit shipped outside ±12 comes back: it is not counted and its rework takes the workshop twice the time.
- So a tight band costs throughput (good units are reworked for nothing) and a loose band costs comebacks. Neither extreme wins: the best band is roughly 12 less twice the spread for a centred workshop, differs by workshop, and no band rescues a centre that has drifted. Only a correction does that, and a correction needs a reading.
- **Sampling.** The player pulls a unit from a workshop to the bench (a button on its row; at most three wait in the tray; a full tray pauses sampling, it never discards or charges). At the bench the unit shows where its piece actually rests: the player slides the same gauge until the picture fits (the same warm and flicker feedback as Part 1) and reads it off. The reading, less the mark, is that unit's offset. Three readings from one workshop give its centre well enough to correct. A careless reading (off by more than 3) sets a correction that is itself off: the bench skill still matters.
- **A new method arrives twice** (at one third and two thirds of the goal): one workshop changes method, its spread and drift change, and the standard that was right is now wrong in a visible way (its comebacks or its rework jump within about 20 s, and Jo says which workshop changed).
- **The town on screen.** The map becomes the county: the town (complete, lit) in the middle, three workshops feeding roads out to villages that light as good units arrive. In the first minute after the handoff, with no standards set, about five units a second leave and villages light without a press: the handoff visibly sped things up. Comebacks show as red marks returning along the road of the workshop that sent them, so the player can see which one is drifting before sampling.
- **Goal, with a bar:** 2,400 good units delivered. The count never falls. A player who sits at the page and sets nothing stalls: with no correction every centre drifts to its cap, where nearly every unit comes back and the rate is close to nothing. A player who leaves loses nothing: the count never falls and the workshops are as they were left, because drift is held while away. The check for this: a run left for an hour and for ten years has the same centres and at least the same count as when it was left.
- **Handoff:** at the goal, "Let Ravi keep the standards". Chapter 5 onwards is the frozen path as today.

### Saves, and the join to the frozen chapters

- A Company run needs state the 2.1.x loader does not know. The run moves to a new key, `intern:run:v3` (state `v: 3`), written from the first save made by the new build; `intern:run:v2` is then read once and never written, as `v1` is today. A 2.1.x tab that meets no v2 change keeps working on its own copy; this is the existing rule for an older tab. The small-games card reads the run's chapter from `intern:run:v2` (falling back to `v1`); it sits outside this folder, so the v3 key needs a one-line change there and a case in its test, written as a patch in the build report and not applied by this game's builder.
- A v2 save in chapters 1 to 3 continues and meets the new Company at its third handoff. A v2 save already inside chapter 4 on the old rules (`stage 3` with `late` set) **stays on the frozen path** and finishes there; it is not migrated mid-chapter. Saves in chapters 5 to 7 are untouched. The fixtures `saves-2.0.0.json` and `saves-2.1.1.json` hold all three cases and must load and reach the ending.
- At the Company's handoff the rules build `late` exactly as `lateFrom` does today, at stage 4 with `completed[3]` at its goal and a ledger row for the Company (crews from the town, branches from the workshops with a standard, trust from the comeback rate). The check: `v1.restore(state.late)` accepts it and the frozen scripted player reaches the ending from it on 20 seeds.

### Screen (320 x 568 first)

Tabs: Line, Bench, People. Line: the goal bar, then three workshop rows, each with its rate, its comebacks in 100, its band (four buttons), "Pull a sample", and its last readings as dots against the band. Bench: one sampled unit on the gauge, whose it is, and after the reading the proposed correction with "Set it" and "Leave it". The strip stays: goal bar, tray, and one suggestion (the workshop with the most comebacks). Budget at 320 x 568: three rows of 64 px, strip 70 px, 24 px spare.

### Bots and bands (each can fail; written before any trial)

- `sensible` (samples the workshop with the most comebacks three times, corrects it, sets its band from its spread, repeats after a method change): 6 to 10 minutes to the goal.
- `all-tight` (band 4 everywhere, never samples): at least 1.3 times sensible.
- `all-loose` (band 16 everywhere, never samples): stalls, or at least 1.5 times sensible.
- `never-sample` (changes bands from the comeback counts, never corrects a centre): at least 1.3 times sensible.
- `cold` (one action every 5 s, follows the suggestion): finishes, within 1.6 times sensible, never over 20 s with nothing worth deciding.
- Idle stalls. Tap bots (pull samples and never read them; press one band button) deliver no more than idle.
- Sensible with every reading off by 6: at least 1.2 times sensible, so the gauge skill is worth something.

### Wildcard (behind a setting, measured)

**Run chart.** Each workshop row draws its last twelve readings as dots against its band, so a drift is seen as a slope before comebacks rise. Setting `chart`, default on, recorded. Measure: a bot that samples round-robin and corrects on a three-reading mean, against one that corrects as soon as three dots sit on one side; time to goal and comebacks, same seeds, and against no sampling plan at all.

### Lab events

`sample {shop}`, `read {shop, off}` (the reading error in gauge units), `standard {shop, band, shift}`, and the existing `prestige`. No free text.

### What I would cut first

The third workshop (two already give "the right setting differs by workshop"), then the second method change.

### Chapter 4 as rebuilt (2.3.0 fix round, 2026-12-03; replaces "The model" and "Bots and bands" above)

The first model let centres creep with every unit made. The review measured that with the reset's stop removed, resetting on every reading beat waiting for three (7.9 against 8.4 min): on a line that keeps moving, frequent correction is right, so the lesson the chapter told was false in its own rules. The rebuilt model is about the real distinction, ordinary scatter against something changed.

- **Between events a centre does not move.** Each unit lands at the workshop's centre plus its own scatter. A reset from one reading of a workshop that had nothing wrong moves a good centre by that unit's scatter.
- **Events move a centre in one step**, always away from the mark, never back toward it: tool wear after a stated amount of work (a unit redone or sent back wears the tool like four), and the two changes of method at one third and two thirds of the goal. A tool at the end of its travel stops wearing. A neglected workshop therefore ends where nothing it makes is good, and stays there: idle stalls for good.
- **Signs.** Every reading is a dot on the workshop's bar. The pale band is that workshop's ordinary scatter (twice its spread). A dot outside the band, or five in a row on one side of the mark, is a sign. Jo names the two signs once, when the first appears.
- **The skill.** Leave a workshop alone while its dots scatter about the mark. Sample and reset when its chart shows a sign. A reset from one far-out dot after a real step is offered and is not scolded: Jo's line two readings after a reset says whether the centre was actually off (helped), was nearer before (made worse), or much the same. It does not depend on how many readings the reset used.
- **Samples carry a stamp** (the workshop's reset count and method). A unit pulled before a reset or a change of method is struck through on the tray, cannot be read into an estimate, and can be put back at no cost. Any tray unit can be put back. "Another from workshop N" puts a workshop N unit on the gauge.
- **The card** (the bottom button) shows the first thing on the one list of things worth doing now (see below). It is drawn filled when the line needs the thing done and outlined, with the word "Optional", when it does not.
- **Door checks** stop work beyond their limit before it ships. Looking at each unit costs time, so a check pays only while a workshop is off its mark.
- **The reset's stop is 5 s** and carries no band: every band is measured with the stop at 0 and as built (NOTES, fix round).
- **Line numbers are counted from finished batches** and band previews from the player's own readings: nothing on the screen follows a centre the player has not measured.
- **Away:** unchanged. No wear, no step and no change of method happens while the player is away.
- **Screen.** The bench picture is the three run charts, with the workshop on the gauge marked. The county map is still not built.

### Chapter 4 after the second fix round (2026-12-03; where it differs from the section above, this one holds)

- **One answer to "does a workshop need me".** `company.need(shop)` returns why, or null: `sign` (its chart shows one), `new` (its method changed and nobody has read it since), `back` (4 or more of its last 40 made came back; on its first 40 since a reset or a change, as soon as 4 of them have), `thin` (fewer than 28 of its last 40 went out good). `view(co).todo` is the one ordered list of things worth doing now, each with its workshop, action and reason (third fix round): the handoff alone when it is open; else the unit on the gauge, a reset whose sign is sure, a unit on the tray, the looser door for a workshop its own door check keeps failing (never a reset for that workshop), a sample for a workshop in need with nothing else offered; and only when none of those exist, the optional items: a door check its last 40 say would ship more, an early dot for a workshop on its first 40 with the count met, a routine sample. The list is never empty while the chapter is open. `company.voices(view, focus, said)` reads the four things the page shows from it: each row's flag (from `need`), one lit badge on the tab where the first item is done, the bottom card (the first item) and Jo's standing line (the first item, whichever workshop is on screen; this reverses the second round's rule that Jo speaks of the workshop on screen). The bench table reads the same list on every draw. The page words them and decides none. "Steady" and "failing" are always shown with the level (4 of 40 back, 28 good).
- **What ends the chapter.** 1,600 good units delivered AND a steady line: every workshop has finished 40 since its last reset, change of method or change of door check, with under 4 back and at least 28 good, and no sign on its chart. With the count met and a workshop failing, Jo names the workshop that keeps Ravi waiting and the card offers its sample. Tools stop wearing once the count is met, so the end is a matter of setting right what is off, not of outrunning wear. No timer, no fail state; doing nothing never opens the handoff.
- **The account.** The handoff takes two presses (third fix round). The first puts a card on the table and the line stands (`co.closing`); the card must be tapped through and survives a reload. It carries three lines (how many came back from customers of those delivered; resets, needed and not; readings) and one sentence from Jo that depends on them. The second press opens chapter 5, and the ledger row for the Company keeps the same three lines. A reset is "not needed" only if the list did not offer it and the workshop was in truth running steady. No stars, no grade words. A save that passed the Company before this build never shows the card.
- **A reset is judged by the next 40 made.** Good out of 40 against what the workshop was making when it was reset: down by 2 or more, "hurt"; still failing, said so; up by 2 or more and steady, "helped"; else "no real change". A reset by 0 is never offered ("It is on the mark; leave it"). The words on the bench and the button are one estimate with opposite signs.
- **Door check.** A comeback costs the workshop 8 units' time (was 4). The buttons forecast in the row's unit and window: good a second, and how many of 40 made come back. A change of door check starts the workshop's 40 afresh; until they are in, nothing is forecast for it.
- **Away.** The line runs untouched while the player is away until the first thing that asks for them (a wear step, a change of method, a count that flags a workshop), and holds there; it stands from the first second if a workshop already needs the player or the count is met. Jo names the workshop on return. (Two earlier rules were dropped: set workshops shipping while away finished the chapter unattended; a line that always stood gave an absence nothing. NOTES.md has the numbers.)
- **Saves.** Same key. Added to the Company's state: `spare` (resets not needed), each workshop's `proved`, and a pending verdict is now `{ was }`. A save from the first build of 2.3.0 is filled in on load (`saves-2.3.0-first.json` is checked); its count is capped at the new goal.
- **Open.** In minutes, adapting the door check does not beat leaving it off, and routine samples of a healthy line do not beat waiting for the counts; both differ in comebacks only. NOTES.md, "Build 2.3.0, second fix round".

## Chapter 5, the network (build 2.5.0)

Status: built. Chapter 5 was the round 1 rules (two kinds of order and a timer, about 3 minutes). It now has its own verb. Chapters 6 and 7 still run on the round 1 rules. NOTES.md (Build 2.5.0) has the measured bands.

### Candidate verbs (each must differ from chapters 1 to 4: fit, route crews, buy and teach, read and reset)

- **A. Time the truck.** Branches use stock; the player chooses when to restock and how much. Built and measured first, then dropped: one fixed load (10) beat every forecast-based rule, 7.8 min against 12 or more. Under steady demand one order size is right (the economic order quantity result), so after one minute the verb is rote.
- **B. Rebalance stock between stores.** Move crates from a store with too many to one with too few. Dropped unbuilt: on a phone it is chapter 3's "send this crew there" with crates in place of crews.
- **C. A reorder point per branch.** Set the level at which each branch reorders. Dropped unbuilt: a stepper per row is chapter 4's door check again.
- **D. Combine loads along one road.** Picked. Branches sit along three roads from one depot. The player picks branches, or a whole road with one tap, and sends the truck. A trip runs to the farthest branch picked on each road and back, plus one second per stop. Branches on one road ride together almost free; a second road costs its whole length again. This is the story's own line for the chapter ("combines loads"). It is a tap grid that fits one thumb at 320 wide, and the map shows the rule in the first minute without words: the truck drives the lane out to the farthest pick and back.

### The rules (`network.js`, state `nw`)

- Seven branches on three roads, 3 to 10 seconds out. Roads 1 and 2 are open from the start; road 3 opens at 80 crates. Each branch orders 1 to 3 crates every 8 to 13 s, spread up to 5 s by the seed.
- A branch whose book holds 6 crates orders nothing more until served. Nothing times out and nothing is lost: waiting costs only the orders a full book did not take.
- The truck holds 12 crates; at 160 delivered a bigger one holds 18. The goal is 240 crates delivered.
- The card under the roads names the road with the most crates per second of trip. One tap on a road's row loads that road. Ravi says so once at 15 s if the player has not sent a truck.
- Idle play stalls: no truck moves without a press. Time away brings the truck home, fills the books, then the network stands. One long step equals the same time in slices, and ten years equals one hour.
- The handoff ends the round 1 commission for chapter 5 in the frozen rules and opens chapter 6 with what three round 1 orders could give: two thirds of them as pooled shipments when the player mostly combined loads (no more than 1.2 roads a trip on the mean), one third otherwise.

### Pacing

Chapter 4 takes the sensible player 7.69 min on the mean (6.8 to 9.5). Chapter 5 takes it 7.8 to 8.3 min over five seeds, so the chapter is as long as chapter 4 and no harder: no timer, no fail state, no lost order. The skill is which road to combine, not when to send: the sensible player's fill threshold from 0 to 100% moves its time only from 8.4 to 8.8 min. Loading every open branch or filling the truck in list order costs 1.12 times or more; the two nearest branches or one branch a trip cost 1.5 times or more. The whole run is about 5 minutes longer than in 2.4.0.

### The variant (a taste call, so a setting)

- Options, "Chapter 5": "Roads" (default) or "Round 1" (the old orders and timer). The run stamps the rules when it enters chapter 5 (`nw.on`), and the lab record names the rules each chapter 5 was played on and every trip.
- Switching mid-chapter keeps both sides' progress: the roads' count and trips stay, and the round 1 orders already delivered stay. The handoff counts whichever rules are on.

### Saves

Same key (`intern:run:v3`) and format; `nw` and `nwT` are added fields with defaults, so a 2.4.x save loads unchanged and a 2.5.0 save still loads in 2.4.0. A 2.4.x save in chapter 5 with a round 1 order delivered or running stays on the round 1 rules and keeps its progress; one that has just arrived follows the setting. Nine 2.4.0 saves (`saves-2.4.0.json`, made by `walks/fixtures-2.4.mjs`) are checked to load and reach the ending.

### Cut

No helper unlock and no closing account card in chapter 5. Chapters 6 and 7 are not rebuilt.

## Round 1 design (kept for the record; the tables above replace its numbers)

The proposed Turkish title is **Stajyerden CEO’ya**. A battery reading lamp on the kitchen table goes dark when someone turns the page. A bent contact has stopped pressing on the battery. By the last shift, people on separate planets can repair their own lamps. The run ends when the last settlement lights up.

The lamp is one of three themes. Kitchen and Garden tell the same rules with a pot of soup and a planted seed; see NOTES.md.

## Whose idea

The owner's public catalogue describes moving up through “hired/trained subagents” (B3). In the repair-game vision the first prestige is to “let your apprentice handle an entire repair by themselves”. Those short fragments are his wording. The rest of this design paraphrases or proposes. He wanted the player to start with a tiny, realistic task, transfer expertise to someone they trained, retain the people, methods, parts and relationships, and have a reason to return to the bench. He wanted reuse to feel worthwhile in itself. In B2 he made the speed of spreading between planets the last problem. A1 gives the rule for apparent uncertainty and asks that every result have an observable cause.

Gemini supplied the English title, its AI-intern framing and a suggestion to take over planets. The owner's independent small-to-big note supplies the planetary endgame too. Here the intern is a person who watches, learns and takes over. The battery lamp, the two contact shapes, the repair ledger, the roles and routes below, and all numeric rules are this experiment's additions. The related repair game has its own campaign and cast. The public source pointers are [catalogue entries A1, B2 and B3](../../docs/ideas/pkm-scan-2026-11-30.md) and the [repair-game vision](../../games/smallworks/docs/vision.md).

## What the player actually does

| Responsibility | Work | Consequence that survives the handoff |
| --- | --- | --- |
| Bench | Open the lamp, inspect the contact, bend it against a visible gauge and test the light. A working fit and a precise fit both count. | The apprentice learns the contact shapes and the quality actually demonstrated. Recoverable pieces accumulate. |
| Workshop | Assign the bench. Fit a recovered contact or order new stock within the shop budget. | The apprentice completes whole jobs while the player supervises. Reuse saves material and earnings can pay for new parts. |
| Business | Book trusted local customers or take larger orders. | Returning customers and completed work support the next contract. |
| Company | Train the next crew or send existing crews to open branches. | Crew experience and branch coverage change the next handoff. |
| Conglomerate | Coordinate local stores or pool shipments across branches. | The supply network carries parts and methods onward. |
| World | Place repair depots or dispatch kits abroad. | Settlement crews inherit the network's capacity. |
| Planets | Choose relay preparation or immediate dispatch and watch the remaining travel time change. | Three inhabited worlds receive working lights. The final ledger names who carried each job, back to the first battery contact. |

The bench stays playable during later work. Its two contact shapes have different marks on the gauge. Reliable fits make an apprentice quicker. Each handoff trades some of the player's precision for another pair of hands and wider reach. It is voluntary. The first one is a witnessed solo repair with a beginning, middle and lit lamp before the workshop opens. Later roles have two operational choices whose effects are shown in their own units. A settled role keeps doing its work while the page is closed. A return never makes a promotion decision for the player.

## Acceptance

1. A fresh phone shows a single repair before any management. The first action changes the object immediately. A contact set poorly can be corrected without a reroll. A precise demonstration leaves a better apprentice than a rough one.
2. Waiting alone cannot teach, hand over a job or finish. A player can remain on the bench indefinitely. The first handoff requires demonstrated work and a whole autonomous repair. After promotion another hand repair measurably helps the active operation.
3. Each of six handoffs reveals a distinct responsibility. Compare reuse with buying under the same initial conditions. Compare a prepared planetary relay with a direct flight. The decisions must change actual material use or elapsed time.
4. A sensible scripted player finishes once in 20–30 simulated minutes at standard pace. Report its input cadence. A tap-only player cannot finish by repeating the first control. A bench specialist can keep repairing without promotion.
5. Saving mid-repair, mid-solo or on a flight and returning after the same elapsed time produces the same result as foreground play. Offline work stops at decisions. The terminal state persists and additional time cannot move it.
6. Reject at least four intentional rule regressions. Check the game and its hint in Chromium and WebKit phone emulation, including 320-pixel play, both languages, reduced motion and a save reload. Identify timing and feel judgements that still need a person.
