# Intern to CEO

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
