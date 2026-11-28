# Design principles and formulas, shared by every game

Written 2026-11-28 from a scan of prior art. The code is in `experiments/kit/`: `curve.js` (difficulty), `econ.js`
(prices, levels, luck) and `feel.js` (following, lag, forgiving input). The tests are `scripts/kit-curve.test.mjs` and
`scripts/kit-principles.test.mjs`.

This is a working document. A game's notes may disagree with it and say why. When a rule here is wrong, change it
here, so the next game gets the correction.

## Why this exists

The owner's observation (2026-11-28): pay-to-win games start with too much fun, then take it away step by step so
that the player wants it back, and sell it back in pieces, each piece worth less than the last. The owner called that
an evil scheme, and said its roots, the psychology and the methods, are real and can serve better purposes, or just
fun. The owner also asked that these shared values live in one place and adapt to each game.

The scan confirms both halves. The curve shapes are ordinary and old. What makes a use exploitative is what the
curve is attached to.

| | The scheme the owner described | What we do with the same mathematics |
|---|---|---|
| The curve | A cost that grows by a fixed ratio against an income that grows slowly, so the wait for the next thing grows without limit (idle-game mathematics, sources E1, E2) | A difficulty that rises fast early and never stops (`grade`), toward limits a hand can still meet (`toward`) |
| What rises | Friction: waiting, grinding, losing | Challenge: the thing the player came to get better at |
| What relieves it | Payment, with each payment worth less (diminishing returns, source E4) | The player's own skill, and upgrades earned by play (`relief`) |
| Who can see the rule | Nobody: prices behind a second currency, odds hidden | Anyone: the rule is in the notes and can be shown on screen |

Practitioner writing describes the first column directly: put the player somewhere uncomfortable and sell the way
out (source X6), and reduce the player's ability to play "until payment is required" (source X1).

## The line between ethical and exploitative

The consumer-protection bodies and the one platform rule the scan read draw the line at disclosure and consent: the
player knows what is real, what is optional and what it costs, and says yes to each charge (sources X2 to X5).
That is their remit, so it is a selected view. Gambling regulators in two countries have drawn the line at the
mechanic itself for some paid random rewards (X8, X22), and the consumer bodies also write about bundles, refunds
and vulnerable players. A true price and a yes do not settle those. The research definition adds intent and consent: a dark
pattern is one "used intentionally by a game creator to cause negative experiences" for players, against their
interest and without their consent (source X1). A later paper argues that no mechanic is dark in itself; the context
and the effect are (source X7). So the tests below ask about the use, not the mechanic.

Nine tests. A design should pass all that apply.

1. **Written down.** Would a player who read the rule object, or feel deceived? (From the disclosure principle
   quoted in X1.)
2. **Never paying.** Can a player who never pays finish and enjoy the game they were shown? (X2, X8. Applies only
   when something is sold.)
3. **Stepping away.** Does a week away cost anything the player earned? It must not. (X9, X10.)
4. **Literally true.** Is every timer, scarcity, chance and price we show true, and in real money where money is
   involved? (X2, X3, X5.)
5. **Regret.** How likely is the player to regret the time or money, or to lose track of it? (X1, nearly word for
   word.)
6. **Wanting, not having to.** After a session, does the player leave with energy, or tense? Low satisfaction of
   competence, choice and connection goes with "having to play", more hours and tension after play (X11, X12).
7. **If nobody could pay.** Would we still build it this way if no payment could remove it? (Our own test, from X1
   and X6. Applies only when something is sold.)
8. **A parent watching.** Would we show this screen to a parent, unchanged? (Our own test, from X2 and X4.)
9. **What we tune to.** Which measure is this change tuned to, and would the player endorse it? Time played and
   return rate are not targets. (Added in the second review round. This lab sells nothing today, so its real risk
   is the player's time and attention, not money: tests 3, 5, 6 and 9 are the ones that bite here.)

These tests are a designer guessing a player's answer. Where a rule matters, show it to testers on the notes page
and record whether they call it fair. Test 6 has no instrument yet; published questionnaires exist (named by a
reviewer, not opened by us).

Rules that follow for this lab. The owner accepted them on 2026-11-28 ("good recommendations overall"), and said
some of these decisions are fine to reopen:

- Difficulty, luck and help never read spending, and nothing bought changes them. A patent describes matchmaking
  built to sell items (X13); a regulator has flagged it (X8). We do the opposite and say so.
- We do not sell chance. If real money ever buys anything, the price is in real money at the point of choice (X2, X5).
- Help that follows the player (`nudge`, `catchUp`) is bounded and is written where a player can read it (the
  game's help), not only in the repository's notes. Whether it is also shown during play is open.
- A handicap such as lag is the same for everyone at that point of the gradient, is never the thing an upgrade is
  sold against for money, and may be eased by upgrades earned in play. **Decided by the owner
  (2026-11-28): lag is added only with a visible cause** in the game (the tray gets heavier, the wind rises). The
  scan's ethics reading puts undisclosed input lag on the exploitative side, because a player who read "we slow
  your tray on purpose" may object. A lag with no visible cause is not shipped. Sky Kitchen's tray now leans by
  how far it is behind the finger, says so on its pause card, and has a "light" setting. Relief from a handicap that is earned by play has time as its price: keep such upgrades
  within reach, or the pattern is the owner's scheme with hours in place of money.

### Each technique, both ways

| Technique | Why it works | Ethical use | Exploitative use | The test |
|---|---|---|---|---|
| Rising difficulty | Skill grows with practice, fast at first (P1) | Challenge rises with the player, toward limits a hand can meet | Difficulty raised to sell relief | 7 |
| Variable rewards | Unpredictable rewards hold attention | Random finds from play; luck that cannot run cold (`fairChance`, `bag`) | Paid boxes, hidden odds (X14, X8) | 2, 4 |
| Near misses | In a slot-machine study, a near miss raised the wish to continue when the player had picked a symbol, though it felt worse and the player controlled nothing (X15). Not shown for games of skill | Honest "so close" in a game of skill | A reveal rigged to stop one short | 4 |
| Celebration | Sound and light mark a win | Celebrate real gains | Fanfare on a net loss (X16) | 4 |
| Streaks | A visible record is hard to break (X17) | A record, with free repair | A reset that takes earned things; paid repair | 3 |
| Timers and waits | Scarce time is a cost | A short wait that paces a session, with waiting shown as plainly as skipping (X2) | Waits that grow until paying is the only sane path (X1, X6) | 2, 7 |
| Limited-time offers | Scarcity | A real end date, stated | A false countdown (X3) | 4 |
| A second currency | It blurs price (X6) | In-game coins that are only ever earned | Coins bought in odd packs | 4 |
| Help that follows the player | Challenge near skill feels good (F1, F5) | Bounded, never tied to money, written down | Raised after a purchase prompt | 1, 7 |
| Catch-up | Close contests hold tension (C1) | A bounded boost for whoever is behind, visible | One that only works against non-payers | 1 |
| Progress shown | Effort rises near a goal (X18); a head start raises completion (X19) | Honest bars on play goals | A bar that slows near the end to sell a boost | 4 |
| Notifications | Unfinished tasks pull people back (X20) | A reminder the player asked for | Guilt, or a threat to a streak | 3 |
| Taking away what was given | A loss is felt more than an equal gain; people adapt to what they have (prospect theory, from memory, not opened) | A tutorial power that is labelled as temporary | An unlabelled early boost removed to create a felt loss, then sold back: the owner's scheme | 1, 7 |
| Imperfect controls, added lag | Felt competence depends on controls (X11). This cuts against degrading them, which is why a visible cause is required | A small, bounded part of a difficulty gradient, the same for all | Hidden degradation with a paid cure | 1, 7 |

## The principles

Each has the rule, the formula and its kit function, what the evidence is, and how sure we are.

### 1. One gradient: easy at first, comfortably hard soon, always nearing its limit

**Rule.** A game has one measure of how far the player has come. Every scalar that difficulty touches reads the same
gradient. Each scalar moves from an easy start toward a limit stated in human units, and never reaches it. Late
steps are too small to feel, so "harder and harder" in the late game comes from modes, new parts and pace, not
from one scalar creeping.

**Geometric where it is the better fit (owner, 2026-11-28).** The log gradient is the default. A scalar that
should run away from the player may be geometric instead: `geometric(start, ratio, progress, per)`, or a scalar
given to `gradient` as `{ start, ratio, per, hard }`. It needs a `hard` bound, and the game's notes say why.

The gradient sets defaults. An assist for one mechanic (a wider window, no tray lag) is a separate setting that a
player can change without lowering everything else; ship it through `settings.js` and record it (a reviewer points
to a platform accessibility guideline that separates per-mechanic assists from presets; not opened by us).

**Formula.** `D = grade(progress, half) = ln(1 + progress / half)` and `v = toward(start, limit, D, rate) = limit +
(start - limit) * e^(-rate * D)`. Together, `v = limit + (start - limit) * (1 + progress / half)^(-rate)`: a power law
in progress toward a floor.

**Where it comes from.** The owner asked for it (2026-11-28). The scan found no source that names "logarithmic
difficulty" as a rule. The evidence is mixed, and it is listed both ways.

Supports the shape:

- One endless runner accelerates by 50, then 30, then 20, then 10 units as speed rises, up to a top speed (G1).
  This is the nearest match: fast early, slower later. Its top speed is reached, where ours is only neared.
- Skill improves fast at first and then slowly, toward a floor (P1). Averaged over people, practice follows a power
  law `T = a + b * N^(-c)`, which is the form of `toward(grade(p))`. This is a resemblance, not a result: nothing
  shows that progress in a game tracks practice, the constants are not fitted to any player, and one person at a
  time is fitted better by an exponential (P1), which is `toward(start, limit, progress / half)` with no `grade`.
- A stated bound is what lets a promise be made ("the window never goes under 110 ms"). A curve with no bound
  cannot promise that.

Cuts against it, or does not decide:

- People judge change by ratio, not by amount (P2, P3). That argues against steps of a fixed amount. It does not
  argue for this curve: it argues for steps of a fixed ratio, which is a geometric curve. It also means the late
  steps of our curve, which are small next to the value, will go unfelt. The late game then gets harder through
  modes, new parts and pace, not through this scalar.
- Other shipped games speed up the other way. One falling-block game takes equal steps off the fall time for its
  first nine levels, so each step is a larger ratio than the last, and the formula used by its modern versions
  speeds up faster still (G2). Lantern's tower climbed geometrically until 2026-11-28. One maze game steps, plateaus, and puts easier
  levels back in at fixed points (G3).
- How fast people react (a mean near 230 ms to a simple signal, P4) does not set a floor for a window. A timing
  window is hit by anticipating, not by reacting, and Sky Kitchen's floors are 110 to 150 ms. (Those floors are
  what its bots sampled, not bounds the game enforces: one of its terms keeps growing with the day.)

**How sure.** The shape is the owner's taste choice and the lab's default to test, with one near precedent. It is
not the industry's rule, and games that people love use steeper curves. Where a game should feel like it runs away
from the player, a geometric scalar may be right; say so in the game's notes. The exponential form above is the
other candidate. Decide between them by play and by the lab records. The constants are each game's.

### 2. Modes multiply, upgrades divide or subtract, and the order is fixed

**Rule.** One order, in `gradient().at`:

1. `pace` multiplies progress (a calm setting climbs at half speed).
2. An upgrade eases one scalar's D with `relief(D, { minus, over })`. `minus` puts the scalar where it sat some
   progress ago, and the gradient still wins in the end. `over` slows that scalar for good.
3. `toward` gives the value.
4. A mode multiplies the value (a rush makes food fall 1.5 times as fast).
5. `hard` bounds it. This is the only promise that holds under a mode. `limit` is where the scalar heads, and a mode
   moves it: a rush of 1.5 starts 1.5 times as hard and heads for 1.5 times the limit. A mode that reaches `hard`
   stops that scalar hardening in that mode; `problems()` reports it.

The owner said (2026-11-28) that a rush multiplier is another scalar, and that upgrades at higher levels can divide
or subtract. Two earlier wordings disagreed on where a mode multiplies: it multiplies the scalar's value, not D,
because a mode that multiplied D would only move the player along the same curve, and a rush should feel different
at every point. The owner is undecided on this (2026-11-28): a ratio that holds all game may make a mode too hard
late on. It stands as a trial. What to watch: under a mode, how far players get before a scalar reaches `hard`,
and where runs end, against the same figures without the mode. The other candidate is a mode that multiplies
progress (`pace`), which is harder early and the same in the end.

**Stacking.** Bonuses of one kind add; kinds multiply: `stack(base, adds, muls) = base * (1 + sum) * product` (E5).
This is a common convention, not a law; each game says which bonuses are which kind.

**Diminishing returns.** `share(x, k) = x / (x + k)`: half at `x = k`, never 1. One large game uses exactly this for
armour with `k = 100` (E3). It makes each further upgrade worth less in share and the same in effective strength.
That is fair when the price is play. It is the "each payment is worth less" half of the owner's scheme when the
price is money.

### 3. State difficulty in human units and report the chance

**Rule.** A window is written in milliseconds, and its notes give the chance that a person lands in it.

**Formula.** A release lands off the mark by a normal error with spread `sd`. `hitChance(width, sd, bias)` is the
share inside the window; `windowFor(chance, sd, bias)` is the inverse for the same bias. Both are a model: report
the figure as modelled until it is checked against the errors players make. The same model is standard for pointing: a target
4.133 spreads wide takes about 96% of taps (P5).

**What sd to use.** Measure it per game. A timed release is anticipation, so start from interval timing: the spread
grows with the interval waited, by very roughly a tenth of it (P6, weak: the constant varies threefold between
studies), so `sd` depends on tempo. Reaction to a signal is a different thing: it varies by 40 to 53 ms from try to
try within one person, around a mean near 230 ms (P4). One rhythm game publishes the error allowed either side of
the beat, 20 to 150 ms by difficulty and judgment (P7); as a `hitChance` width that is twice the figure.

**Pointing and choosing.** Time to reach a target grows with `log2(distance / width + 1)` (P5); time to choose among
`n` equally likely, well-learned options grows with `log2(n + 1)` (P8). Both are in the doc for sizing buttons and
menus; neither is in the kit, because their constants are per device.

### 4. Aim for a success rate, and say which one

**Rule.** When help follows the player, pick the win rate to aim at and write it down. No number is a law.

**Formula.** `nudge(level, won, { target, step })` moves up by `step * (1 - target)` after a win and down by
`step * target` after a loss, so its drift is zero where the player wins `target` of the time. It gets there only
if harder levels really are harder for this player and the point lies inside `lo` and `hi`, which a game must
always pass. Psychophysics has used such
staircases for decades: two wins to step up and one loss to step down settles at 70.7% (F2). A fuller version keeps
a skill number and a difficulty number and updates both, as in chess ratings (F3).

**What the evidence does not say.** See "Claims that did not hold up": 85% is a result about learning rate in a
model, not about fun; flow is not simply "challenge equals skill"; the inverted U of arousal is folklore in its
popular form. One chess study found enjoyment highest in close games (F6, not opened by us).

**Hidden or shown.** One small experiment found a hidden time adjustment raised immersion and nobody noticed (F4).
Another found that telling players a game adapts raised immersion even when it did not (F5). A design text says to
hide it; players who spot it may play badly on purpose (C2). The evidence is thin both ways. Our rule comes from the
ethics tests, not from the evidence: write it down, bound it, never tie it to money. Neither study asked how
players feel on finding out about an adjustment they were not told of.

### 5. Pace is not difficulty: build, peak, rest

**Rule.** Difficulty is the trend. Pacing is the wave on top of it. After a peak, rest.

**Formula.** `sawtooth(progress, period, drop)` climbs inside a period and drops back by `drop` at its edge; feed it
to `grade`. Each rest is harder than the one before. This eases every scalar at each edge on purpose, the one
allowed exception to "never eases": run `problems()` on the progress before the sawtooth. The drop is an instant
followed by a climb. A held rest, as in C3, needs the game to hold it.

**Where it comes from.** One co-operative shooter's director cycles build-up, a held peak of 3 to 5 s, a fade and a
rest of 30 to 45 s, and its designer says it "adjusts pacing, not difficulty" (C3). A platformer's levels introduce,
develop, twist and conclude (C4, second-hand). A maze game restores easier levels at fixed points (G3). A designer's
argument: without rest, the loudest setting becomes the new normal (C5). All of it is practice and argument; no
experiment.

### 6. Catch-up: bounded, and in the open

**Rule.** Whoever is behind may get a boost that grows with the gap, up to a stated maximum.

**Formula.** `catchUp(gap, max, half) = 1 + (max - 1) * gap / (gap + half)`.

**Where it comes from.** A framework paper shows how a leader's advantage compounds until "tension and agency are
lost", and suggests helping those behind (C1). An endless runner cuts speed to 0.7 of itself on a stumble, which is
a catch-up built into the rules (G1). Players call it cheating when a machine opponent's luck looks arranged (C6,
opinion). That stumble is not help scaled to a gap, so it is a loose precedent. We opened no experiment on what
makes a catch-up feel fair; reviewers name experiments on balancing in racing games and on aim assistance (not
opened). "Bounded and visible" is our inference, and it does not promise that the leader finds it fair: to the
leader, catch-up is a tax on skill. Feedback loops that widen or close a lead are standard design vocabulary
(from memory, not opened).

### 7. Progression: prices by ratio, levels by power

**Formulas.** `cost(base, rate, owned) = base * rate^owned`; `bulkCost` and `maxBuy` are its closed forms (E1, checked
twice). One idle game uses a rate of 1.07 (E1); the range 1.07 to 1.15 often quoted is from memory. `xpFor(level,
base, power) = base * level^power`: three shipped examples are cubic (E6), quadratic (E7, from memory) and
exponential (E8). They are examples, not a survey, and some are piecewise; the kit's one family is not a standard.

**The warning.** An exponential price against income that grows as a polynomial means the wait for the next purchase
grows without limit (E1, E2; the conclusion is ours). In a game with no shop for money that is a natural end to a
tier, and a reset with a carried bonus is the usual answer (E9). The curve alone is not the scheme: a shop that
sells only looks is harmless, and an unpaid grind can still press. The scheme is selling relief from a wait that
was built to be sold.

### 8. Fair luck

**Formula.** `fairChance(C, misses) = min(1, C * (misses + 1))`, reset by a hit, with `fairC(p)` finding the `C`
whose long-run rate is `p`. One large game uses it: a nominal 25% has `C` near 0.0847 (E10, checked twice, and our
test reproduces it). `bag(items, rand)` deals every item once per refill, and a refill does not open with the item
just dealt (E11).

**Why.** Counting from a hit, a flat 25% misses the next ten tries about one time in eighteen. Fair luck at a
nominal 25% does so about one time in two thousand, and cannot miss twelve. It serves the player and passes test
1: the rule can be printed.

**Two cautions.** The chance right after a hit is `C`, 8.5% here, so a bare "25%" on screen fails test 4: show
"about 25%, rising after each miss". And count a miss only on a try that matters, or players spend cheap tries to
load the one that does (a known exploit, from memory).

### 9. Feel: follow, forgive, answer every action

**Follow at any frame rate.** `follow(now, target, dt, rate)` is the exact step of "close the gap at `rate` a
second" toward a target that stays put. Adding a fixed share of the gap each frame is faster on a faster screen, so the same game would be easier
on one phone than another (L5, L6). Against a steadily moving target the follower runs `1 / rate` seconds behind:
`lagMs(rate)`. Stepped once a frame it runs a little less, `dt / (e^(rate * dt) - 1)`; at 60 frames a second a
30 ms setting reads as 22 ms, and as 16 ms at 30 frames and 26 ms at 120, so a lag setting is not the same on
every phone. `spring` is the exact step of a critically damped spring (L7): from rest it never passes the target;
arriving with speed it passes once. `trail(now, target, dt, lag)` is for a lag the player is meant to feel: it
settles exactly `lag` behind a steady target on every screen.

**Forgive.** `forgive({ coyote, buffer })`: a press a little late or a little early still counts. One well-known
platformer's published code allows 0.1 s after leaving a ledge, nudges the player 4 pixels round a corner, and makes
the box that can be hurt smaller than the picture; its designer lists ten such helps and says the game "wants you
to succeed" (L8, L9). Players do not see these. They pass test 1 easily: nobody objects on reading them. The kit
keeps a match once made, so a game that polls input a frame later does not lose a press that was in time.

**Answer every action.** Sound and motion on every action (`fx.js`). One study found medium and high amounts of such
feedback beat both none and extreme amounts (L10, second-hand). Shake comes from `shake(trauma)`, so small knocks
barely move the screen (L11, from memory). Accessibility rules: no more than three flashes in any second (L12);
shake can be turned off, and is off when the device asks for reduced motion (L13, L14).

**Lag as a difficulty scalar: what the evidence says.** The owner liked a slight lag on Sky Kitchen's tray that does
not read as broken, on the idea that visible imperfection pushes players to sharpen their timing (2026-11-28). The
scan found:

| Question | Finding |
|---|---|
| Can people see it? | When the object is under the finger, people can tell 11 ms of drag lag from none in a side-by-side test. When the object is shown away from the finger, 55 ms. For a tap, 69 ms (L1, checked twice) |
| On a real device? | Added to a device's own 50 to 100 ms, 17 ms more was picked out 63 to 75% of the time and 33 ms more 85 to 94% (chance is 50%) (L1) |
| Does it make the task harder? | Yes. Dragging to a target is measurably slower at 25 ms total lag than at 10 ms, and slower again at 50 ms; lag hurts most for small and far targets (L2, checked twice) |
| What do people do about it? | They slow down, or move fast and wait for the object to catch up (L2) |
| Does it train timing? | Nothing opened tests this. One study of reaching found added delay moves learning from automatic to deliberate (L3); that points against, weakly |
| Does it read as broken? | Nothing opened measures this |

**How far those studies carry.** They inserted a pure delay between finger and picture. `follow` is smoothing: it
trails a steady drag by a fixed time and also rounds off starts and stops. So the studies are an analogy for our
tray, not a measurement of it. The costs in L2 were measured at 10 to 50 ms of total delay on a lab device; what
20 ms more costs on top of a phone's own 50 to 125 ms (L1, L2) is not known. Sky Kitchen's setting reads as about
15 to 34 ms at 60 frames a second. (The owner then asked for it to be raised to the stated range; since
2026-11-28 it uses `trail` and is 22 to 42 ms at any frame rate.)

So lag plausibly works as a difficulty scalar, and plausibly can be seen where the tray sits under the finger;
neither is shown for this tray. The claim that it sharpens players is unsupported, neither shown nor refuted.
What follows for a game that uses lag:

- State it as a time, step it with `trail` so it is that time on every screen, and bound it. Sky Kitchen does all
  three.
- The device adds its own delay, which the game cannot see, and the frame rate changes what a setting means. The
  same setting feels worse on a slow phone.
- Give the lag a visible cause: weight, a tilt, a spring. Designers present lag as intended motion for this reason
  (L2). This is a condition, not a tip (the owner's decision, see the lab rules above).
- Whether the lag reads as broken is a question for a person's play. Whether it trains timing cannot be read from
  ordinary play records, because lag rises with progress along with everything else and weaker players leave. It
  needs two matched groups, one practising with lag and one without, tested afterwards on the same task with none.
- Offer "no tray lag" as a setting (see principle 1 on assists).

## Claims that did not hold up

| Popular claim | What the scan found |
|---|---|
| "Players have the most fun at 85% success" | The 85% result is about learning rate for a model learner on two-choice tasks. It has no human data and no measure of enjoyment; its link to flow is labelled as proposed (F7) |
| "Arousal against performance is an inverted U" | The 1908 paper measured shock strength against habit learning in forty mice, and the result depended on the task (F8). Later reviews call the popular law folklore (F9, not opened) |
| "Flow is challenge equal to skill" | A meta-analysis found the balance only moderately related to flow (F10). Later models need both to be high (F11) |
| "Power law of practice" | True of averages. One person's curve is closer to exponential (P1) |
| "The shooter's director adjusts difficulty" | Its designer says pacing, not difficulty (C3) |
| "Hidden difficulty adjustment makes players feel cheated" | **Untested, not refuted.** Two small studies measured immersion, not trust, and neither asked players who had found out (F4, F5). Design writing reports the opposite (C2, C6) |
| "Unfinished tasks are remembered better" | A 2025 meta-analysis did not find it. The pull to resume them held (X20) |
| "Loot boxes cause problem gambling" | **Mixed.** The link is correlational (X14); one government said cause is not established (X21). Two national regulators have classed some paid random rewards as gambling (X8, X22); a reviewer notes a 2022 court ruling reversed one such action (not opened) |

## The kit

| File | Function | Use |
|---|---|---|
| `curve.js` | `grade`, `toward` | The gradient (principle 1) |
| | `relief` | An upgrade eases one scalar (2) |
| | `geometric` | A scalar that grows by a fixed ratio, where that fits better (1) |
| | `gradient(opts, scalars)` | Several scalars with modes, upgrades and promises; `at`, `table`, `problems` (1, 2) |
| | `sawtooth` | Rests after peaks (5) |
| | `hitChance`, `windowFor` | A window in ms as a chance, and back (3) |
| | `nudge` | Help that heads for a chosen win rate, inside stated bounds (4) |
| | `catchUp` | A bounded boost for whoever is behind (6) |
| `econ.js` | `cost`, `bulkCost`, `maxBuy` | Prices by ratio (7) |
| | `xpFor`, `levelAt` | Levels by power (7) |
| | `share`, `stack` | Diminishing returns; adding and multiplying bonuses (2) |
| | `fairC`, `fairChance`, `bag` | Luck that cannot run cold (8) |
| `feel.js` | `follow`, `lagMs`, `rateForLag` | Following at any frame rate; lag in ms (9) |
| | `trail` | A stated lag that is the same on every screen (9) |
| | `spring` | Motion that settles without swinging; no overshoot from rest (9) |
| | `forgive` | A press a little early or late still counts (9) |
| | `shake`, `cool` | Shake from trauma (9) |

The kit holds formulas and no tuning (kit rule 2): every number is the game's. A few functions have defaults
(`nudge` target 0.8, `catchUp` max 1.25, `forgive` 0.1 s, `xpFor` 100 and 2, `shake` 2). They are placeholders so
a first call runs, not recommendations; a game passes its own and says why in its notes. All three files are pure and run in
Node, so a game's `sim.js` and its bots use the same code as the page. They are not for a sim that two phones run in
lockstep, because `Math.exp`, `Math.log1p` and `Math.pow` may differ in the last bit between engines; there, one side
works the numbers out before the match and sends them.

**How a game adopts the gradient.** Follow the worked example in `experiments/kitchen/NOTES.md` ("One difficulty
gradient"):

1. Pick the one measure of progress. Make sure it never steps back.
2. List the scalars, each with an easy start and a limit in human units.
3. Write the pass line before changing the page, and have the game's bots assert it. Run `gradient().problems()`
   with the hardest mode and the strongest upgrades as well as with none, and out to the furthest progress a player
   can reach. It checks the steps it is given, plus whether a mode carries a limit past `hard`: starts at the
   start, never eases, hardens most early, has not stopped, is not held by its promise. It is a sampled check, not
   a proof.
4. Print the table in human units (`gradient().table`, `hitChance`) in the game's notes.
5. Say what the bots cannot see, and ask a person to play.

## Where each game stands (a proposal; nothing was retuned)

Changing how a game feels is a taste call, and a game's bots must cover the change. This table is where to look
first.

| Game | Difficulty today | What the gradient would change | First step |
|---|---|---|---|
| Sky Kitchen | On the gradient since 2026-11-28. Tray lag has a visible cause and is 22 to 42 ms on every screen | Chop slide, blender taps, patience and arrivals still step by rank | Move those (first in the owner's agreed order, then Boat and Flock) |
| Lantern | On the gradient since 2026-11-28: story, endless and tower each read `grade` and `toward` | Done in its own change | A person's play; the old curves as a setting if the new ones feel wrong |
| Paper Boat | Daily speed-up is linear to a cap of 0.6 | Same shape change | Bots first |
| Night Flock | Bridge narrows by one unit a level, to a cap of 20 | A width that nears a stated least width | Bots first |
| Ant Promotion | Size and reach step by level | Probably none: it is a ladder of creatures, not one scalar | Leave |
| Crumbwar, Thumb Duel, Cinderhill | Lockstep or server sims | Where one server steps the world and sends it (Crumbwar), the server may use these during a match. Where peers each work out the same state, only numbers worked out before the match | `catchUp` is the candidate for Crumbwar; Cinderhill's rival strength per mission could read `grade` |
| Small games | Mostly fixed levels | `fairChance` and `bag` where luck decides; `forgive` on timed taps | As each is next touched |

## What is not verified

- No person has played anything in this change. The kit is arithmetic with tests.
- Sources marked "agent" were opened by a research agent, which read them through a tool that summarises pages, so
  a short quote may not be word for word. Sources marked "twice" were also checked by a second reader or by
  searching the page text. Sources marked "memory" were not opened by anyone in this scan.
- The research ran as six agents with separate briefs (flow and adaptation; practice and perception; progression
  mathematics; pacing; feel; monetisation and ethics). They did not see each other's work. It was not a blind test
  of one question by several readers.
- The lab rules are the owner's decisions (2026-11-28), open to being reopened. The nine tests are ours. The owner's words cover the pay-to-win scheme and the wish to use its roots for better purposes.
- Second review round (2026-11-28): two outside-model reviews (one of the code, one of this page) and one more
  in-house review. A third outside model could not run (its quota was spent). Their findings are folded in above;
  the code findings each have a test. Prior art the reviewers named and nobody here opened is marked "not opened"
  where it appears, and has no entry in the source list.

## Sources

Status: **twice** = opened by a research agent and checked again; **agent** = opened by a research agent only;
**memory** = not opened.

### Practice and perception

| | Source | Status |
|---|---|---|
| P1 | Power law of practice, and Heathcote, Brown and Mewhort 2000, "The power law repealed" (Psychonomic Bulletin and Review 7). https://en.wikipedia.org/wiki/Power_law_of_practice | agent (the encyclopedia page; the paper itself was not readable) |
| P2 | Weber-Fechner law. https://en.wikipedia.org/wiki/Weber%E2%80%93Fechner_law | agent |
| P3 | Stevens's power law. https://en.wikipedia.org/wiki/Stevens%27s_power_law | agent |
| P4 | Woods et al. 2015, simple reaction time in 1,469 people. https://pmc.ncbi.nlm.nih.gov/articles/PMC4374455 | agent |
| P5 | Fitts's law and effective width. https://en.wikipedia.org/wiki/Fitts%27s_law and https://www.yorku.ca/mack/chi2008.html | agent |
| P6 | Interval timing variability. https://pmc.ncbi.nlm.nih.gov/articles/PMC3019300 | agent |
| P7 | A rhythm game's published hit windows. https://osu.ppy.sh/wiki/en/Beatmap/Overall_difficulty | agent |
| P8 | Hick's law. https://en.wikipedia.org/wiki/Hick%27s_law | agent |

### Flow, arousal and adaptation

| | Source | Status |
|---|---|---|
| F1 | Chen 2007, "Flow in Games (and Everything Else)", CACM 50(4). https://khoury.northeastern.edu/~lieber/courses/csu670/f08/materials/p31-chen-flow-in-games.pdf | agent |
| F2 | Levitt 1971, "Transformed Up-Down Methods in Psychoacoustics", JASA 49. https://moodle2.units.it/pluginfile.php/553227/mod_resource/content/0/Levitt_1971_SCALA.pdf . The weighted form in `nudge` is usually credited to Kaernbach 1991 | agent; the Kaernbach credit is memory, and our test shows the settling point |
| F3 | Pelánek 2016, "Applications of the Elo Rating System in Adaptive Educational Systems". https://www.fi.muni.cz/~xpelanek/publications/CAE-elo.pdf | twice |
| F4 | Denisova and Cairns 2015, "Adaptation in Digital Games". https://www-users.york.ac.uk/~pc530/pubs/Denisova_CHIPLAY15.pdf | agent |
| F5 | Denisova and Cairns 2015, "The Placebo Effect in Digital Games". https://www-users.york.ac.uk/~pc530/pubs/Denisova2_CHIPLAY15.pdf | agent (abstract) |
| F6 | Abuhamdeh and Csikszentmihalyi 2012, enjoyment in online chess | memory |
| F7 | Wilson et al. 2019, "The Eighty Five Percent Rule for Optimal Learning", Nature Communications 10. https://escholarship.org/content/qt0v22s4g4/qt0v22s4g4.pdf | agent |
| F8 | Yerkes and Dodson 1908. https://psychclassics.yorku.ca/Yerkes/Law/ | agent |
| F9 | Teigen 1994; Corbett 2015, "From law to folklore" | memory |
| F10 | Fong, Zaleski and Leach 2015, meta-analysis of challenge-skill balance. https://instituteofcoaching.org/resources/challenge%E2%80%93skill-balance-and-antecedents-flow-meta-analytic-investigation | agent (abstract) |
| F11 | Peifer et al. 2022, "A Scoping Review of Flow Research". https://www.frontiersin.org/articles/10.3389/fpsyg.2022.815665/full | agent |
| F12 | Hunicke and Chapman, "AI for Dynamic Difficulty Adjustment in Games". https://users.cs.northwestern.edu/~hunicke/pubs/Hamlet.pdf . It has no player results | agent |

### Pacing, catch-up and shipped curves

| | Source | Status |
|---|---|---|
| C1 | Hunicke, LeBlanc and Zubek, "MDA: A Formal Approach to Game Design and Game Research". http://users.cs.northwestern.edu/~hunicke/MDA.pdf | twice |
| C2 | Dynamic game difficulty balancing, citing Rollings and Adams. https://en.wikipedia.org/wiki/Dynamic_game_difficulty_balancing | agent |
| C3 | Booth 2009, "The AI Systems of Left 4 Dead". https://cdn.fastly.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf | agent (two agents; numbers from a mirror) |
| C4 | A report of the four-step level design interview. https://www.nintendolife.com/news/2012/04/super_mario_3d_land_director_shares_level_design_inspirations | agent, second-hand |
| C5 | Stout, "Trinity, part 6: intensity ramps". https://gamedeveloper.com/design/trinity-part-6---intensity-ramps | agent |
| C6 | A press piece on arranged-looking item luck in a kart racer. https://kotaku.com/either-im-paranoid-or-mario-kart-8-deluxes-ai-is-cheati-1795819005 | agent, opinion |
| G1 | "Tuning Canabalt". https://gamedeveloper.com/design/tuning-canabalt | agent |
| G2 | NES Tetris speed table, and the guideline formula `(0.8 - (level - 1) * 0.007)^(level - 1)` seconds a row. https://tetris.wiki/Tetris_(NES,_Nintendo) and https://tetris.wiki/Marathon | twice (the formula; the page drops the exponent mark, and the value at level 20 confirms it) |
| G3 | The Pac-Man Dossier, table A.1. https://pacman.holenet.info/ | agent |

### Progression and luck

| | Source | Status |
|---|---|---|
| E1 | Pecorella, "The Math of Idle Games, Part I". https://www.gamedeveloper.com/design/the-math-of-idle-games-part-i | twice |
| E2 | The same, Part II. https://www.gamedeveloper.com/game-platforms/the-math-of-idle-games-part-ii | agent |
| E3 | Armour as `100 / (100 + armour)`. https://wiki.leagueoflegends.com/en-us/Armor | agent |
| E4 | Schreiber, "Game Balance Concepts", levels 2 and 3. https://gamebalanceconcepts.wordpress.com/2010/07/14/level-2-numeric-relationships/ | agent |
| E5 | One game's stacking convention. https://cw-warframe-guides.github.io/guides/mod-adv/ | agent |
| E6 | Cubic level curves. https://www.serebii.net/games/exp.shtml and https://github.com/pret/pokered/wiki/Add-a-new-growth-rate | agent |
| E7 | `500 * L * (L - 1)` in a tabletop game | memory |
| E8 | A level curve with `2^(L / 7)`. https://oldschool.runescape.wiki/w/Experience | agent |
| E9 | Pecorella, Part III, reset formulas. https://www.gamedeveloper.com/design/the-math-of-idle-games-part-iii | agent |
| E10 | Chance that grows with each miss. https://diplograph.net/notes/games/randomness/dota-2-prd | twice |
| E11 | Shuffle bags. https://code.tutsplus.com/shuffle-bags-making-random-feel-more-random--gamedev-1249t | agent |

### Monetisation, regulation and ethics

| | Source | Status |
|---|---|---|
| X1 | Zagal, Björk and Lewis 2013, "Dark Patterns in the Design of Games". https://gup.ub.gu.se/file/101018 | twice |
| X2 | UK Office of Fair Trading 2014, "Principles for online and app-based games". https://assets.publishing.service.gov.uk/media/5a7c6a29e5274a5590059b52/oft1519.pdf | agent |
| X3 | US Federal Trade Commission 2022, "Bringing Dark Patterns to Light". https://www.ftc.gov/system/files/ftc_gov/pdf/P214800%20Dark%20Patterns%20Report%209.14.2022%20-%20FINAL.pdf | agent |
| X4 | FTC 2022, order against a game maker over its purchase flow. https://www.ftc.gov/news-events/news/press-releases/2022/12/fortnite-video-game-maker-epic-games-pay-more-half-billion-dollars-over-ftc-allegations | agent |
| X5 | EU consumer authorities 2025, principles on in-game currencies. https://commission.europa.eu/news-and-media/news/european-commission-hosts-stakeholders-talks-application-cpc-networks-key-principles-games-virtual-2025-06-03_en ; and a platform rule on disclosing odds. https://developer.apple.com/app-store/review/guidelines/ | agent |
| X6 | Shokrizade 2013, "The Top F2P Monetization Tricks". https://www.gamedeveloper.com/business/the-top-f2p-monetization-tricks | agent, practitioner opinion |
| X7 | Deterding, Stenros and Montola 2020, a critique of the dark-pattern concept. https://eprints.whiterose.ac.uk/156460/1/DiGRA_2020_paper_189.pdf | agent |
| X8 | Belgian Gaming Commission 2018, report on loot boxes (English translation). https://www.skadden.com/-/media/files/publications/2019/08/video-gaming-egaming-law-update/fn12_onderzoeksrapportlootboxenengelspublicatie.pdf | agent |
| X9 | Hodent, "Ethics in the videogame industry". https://www.gamedeveloper.com/business/ethics-in-the-videogame-industry-a-mythbusting-and-scientific-approach | agent, opinion |
| X10 | UK Information Commissioner, children's code, standard 5. https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/5-detrimental-use-of-data/ | agent |
| X11 | Ryan, Rigby and Przybylski 2006, "The Motivational Pull of Video Games". https://www.rochester.edu/warner/lida/wp-content/uploads/2022/11/02bfe513dd59366750000000.pdf | agent |
| X12 | Przybylski et al. 2009, harmonious and obsessive passion in play. https://repository.essex.ac.uk/1605/ | agent (abstract) |
| X13 | US patent 9,789,406, matchmaking to drive purchases. https://patents.google.com/patent/US9789406B2/en . A design described, not shown to be in use | agent |
| X14 | Zendle and Cairns 2018, loot box spending and problem gambling. https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0206767 | agent |
| X15 | Clark et al. 2009, near misses (Neuron 61), from the publisher's release. https://www.eurekalert.org/news-releases/874059 | agent, release only |
| X16 | Dixon et al. 2010, losses disguised as wins, from a thesis abstract. https://uwspace.uwaterloo.ca/items/248ce076-9da3-45ba-88bf-82c6b5f4dac5 | agent, second-hand |
| X17 | Streak experiments, from a school write-up. https://knowledge.insead.edu/marketing/consumer-streaks-are-motivating-key-keeping-them-alive | agent, second-hand |
| X18 | Kivetz, Urminsky and Zheng 2006, the goal gradient. https://business.columbia.edu/sites/default/files-efs/pubfiles/1200/goalgradient.pdf | agent (abstract) |
| X19 | Nunes and Drèze 2006, endowed progress, from a secondary article. https://www.gamedeveloper.com/game-platforms/the-psychology-of-games-the-endowed-progress-effect-and-game-quests | agent, second-hand |
| X20 | Ghibellini and Meier 2025, meta-analysis of the Zeigarnik and Ovsiankina effects. https://ideas.repec.org/a/pal/palcom/v12y2025i1d10.1057_s41599-025-05000-w.html | agent (abstract) |
| X21 | UK government 2022, response on loot boxes. https://gov.uk/government/consultations/loot-boxes-in-video-games-call-for-evidence/outcome/government-response-to-the-call-for-evidence-on-loot-boxes-in-video-games | agent |
| X22 | Netherlands gaming authority 2018, study of loot boxes | memory |

### Feel

| | Source | Status |
|---|---|---|
| L1 | Deber, Jota, Forlines and Wigdor 2015, "How Much Faster is Fast Enough?" (CHI). https://www.tactuallabs.com/papers/howMuchFasterIsFastEnoughCHI15.pdf | twice |
| L2 | Jota, Ng, Dietz and Wigdor 2013, "How Fast is Fast Enough?" (CHI). https://www.tactuallabs.com/papers/howFastIsFastEnoughCHI13.pdf | twice |
| L3 | Hadjiosif et al. 2025, feedback delay and motor learning (Scientific Reports). https://pmc.ncbi.nlm.nih.gov/articles/PMC12062458 | agent; a different task |
| L4 | Claypool and Claypool 2006, "Latency and Player Actions in Online Games" (report version). https://ftp.cs.wpi.edu/pub/techreports/pdf/06-13.pdf . Network delay: about 100 ms hurts first-person play, 500 ms third-person, 1000 ms strategy | agent |
| L5 | Driscoll, "Frame Rate Independent Damping using Lerp". https://www.rorydriscoll.com/2016/03/07/frame-rate-independent-damping-using-lerp/ | agent; our test shows the frame-rate claim |
| L6 | "Exponential smoothing". https://lisyarus.github.io/blog/posts/exponential-smoothing.html | agent |
| L7 | Holden, "Spring-It-On: The Game Developer's Spring-Roll-Call". https://theorangeduck.com/page/spring-roll-call | agent; our test shows no overshoot |
| L8 | "Celeste and Forgiveness". https://maddymakesgames.com/articles/celeste_and_forgiveness/index.html | agent |
| L9 | That game's published player code. https://raw.githubusercontent.com/NoelFB/Celeste/master/Source/Player/Player.cs | agent |
| L10 | Kao 2020, "The effects of juiciness in an action RPG", as reported in a survey. https://ar5iv.labs.arxiv.org/html/2011.09201 | agent, second-hand |
| L11 | Shake as the square of trauma (a conference talk on cameras); "Juice it or lose it" (2012); "The art of screenshake" | memory |
| L12 | WCAG 2.3.1, three flashes. https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html | agent |
| L13 | Xbox Accessibility Guideline 117. https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117 | agent |
| L14 | `prefers-reduced-motion`. https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion | agent |
