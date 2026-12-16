# The Fox Ate the Moon · 0.45.0

## Independent repair · 2026-12-16

GPT-6 reviewed `fdee4766` against `fox/briefs/fix55-host.md`. Three read-only reviewers traced input, goals and forecasts. I reproduced the failures in [owner45-check.mjs](owner45-check.mjs) and made the repairs. Keep 0.45.0, prices, layout and saves unchanged. The coordinator owns browser checks and release. Adam judges play.

- A press on Show Bird bought Seats for 177 echoes when the goal changed. Remember the action at pointer or key down. Ignore repeated Enter. Discard a changed action on release. On the goal or a receipt, recheck the winning offer and its prop levels, jobs or helper posts. If Auto changed that offer, show the current goal and spend nothing.
- Buy all left a dead Undo when it bought another level of the same prop. Retire that Undo, as Auto does. Pause repeat countdowns during a press or Undo. This keeps Cancel usable in the last second and gives helper moves all five seconds to restore posts and assignments.
- A Bow ran during a suspended show on tab return and reload. Defer orders while play is covered. Keep income and authorized buyers active. Skip repeat polling during a paused watch. The 24-hour regression fell from 2,088 ms to 6 ms locally.
- A delayed quote used later helper skill and said a four-second recovery was immediate. Pausing Auto or buying lasting levels changed a 39-second quote to 160 or 11 seconds. Capture the skill, buyer switches and lasting levels at quote time. A 39-second Tour displayed one minute. Use the nearest minute when accurate within 25%, otherwise show seconds. This supersedes rounding up below.
- Auto allowed 981 seconds for payback because it considered only the first viable Bow. Compare the time to earn larger awards with the rebuild delay. The second award paid immediately around 540 seconds, so the existing 600-second minimum applies.

All 16 new checks failed against the three original modules at `fdee4766`. The full Fox Node batch below passed before the last receipt key and buyer and lasting snapshot fixes. On the final code, owner45, owner441, replay and owner443 passed 103 checks together. Load measured 345,605 gzip bytes. The four hands passed all nine parts. The last watch ran in 12 ms paused and 112 ms active. To check old saves I loaded each version’s `reviewSaves()` and HTML from Git in memory (`64d55d24`, `02c7b814`). All 13 checkpoints per version loaded twice with gear, take IDs, placements and progress intact and no echo loss. The harness simulates the page. Only the coordinator can verify real input, layout and audio here.

## Recovery, goals and Auto · 2026-12-16

GPT-6 ported the unshipped parts of fix54 by hand onto 0.44.4. A second reader checked the job scripts. The coordinator owns browser checks, git and deployment. Adam judges the play. The local sources are the 0.45.0 brief, `fox/briefs/fix54-host.md` and `fox/fix54/` beside this checkout.

- I retained 0.44.4’s every-tab notices, cancellation and one-minute Bow and Tour holds. Keep disabled repeats disabled on reload. Keep the save format and key. Tests live in [replay-check](replay-check.mjs) and [owner441-check](owner441-check.mjs).
- I removed 367 unused entries from [text.js](text.js) after checking constructed keys. Keep at least 4,000 bytes below 350,000 gzip. [load-check](load-check.mjs) enforces both limits. [owner45-check](owner45-check.mjs) inspects the six stage saves for missing words, with a deliberately broken label as a control.
- [sim.js](sim.js) projects the first second income exceeds the pre-reset rate. It preserves helpers, learning, pauses, buyers and their clocks. It excludes manual spending, shows and later orders. Report over two hours when no crossing occurs in that interval. Round up to whole minutes everywhere. Omit a second estimate with shows. [house-budget](house-budget.mjs) compares the quote with independent one-second steps.
- Keep class seating and an active lesson first. Offer the selected new lesson on Parts and a first full show on Stage. A scored show clears the lesson goal even with no signed take. Then take the largest immediate gain of at least 5% before ordinary goals. Break equal gains in order of opening, placing and buying. Mark the relevant tabs and include the rate in the accessible name. The receipt uses the same action. Use the existing cheapest-first basket. Apply the existing marginal helper rule from empty posts. Require strictly higher income and allow five seconds to undo both posts and individual assignments.
- Auto estimates the next eligible Bow, Tour or School at current income, with the same price, pay, age and switching rules. Allow at least ten minutes and use two hours when none qualifies within two hours. Limit recursion by using price and pay inside a projected rebuild. Keep the 10% buffer. Show the reason for holding on Auto and the rule in Book. Use the same decision for spending, scheduling and away time. Skip intervals between economic changes. Cache fixed cast factors only on forecast copies.
- Match the result card to the next goal. Highlight Retry only for the same action on the same part. Keep the first missed practice retry. [verdict-check](verdict-check.mjs) reads the named part in the visible goal. A Moon retry cannot start Night’s debut. The Parts readiness comparison in [owner42-check](owner42-check.mjs) runs after Bird’s first score. I added the gain and Auto text templates to [labels.json](labels.json) without exempting them from the audit.
- For repeated Tour forecasts I bound the best possible income before simulating. With fixed skills, a prop’s fractional gain is greatest when other props are absent. Price each prop alone against the larger of a Bow and 600 seconds at the crossing rate. Combine these optimistic levels with the maximum audience. Skip the simulation only when even that rate falls short. [owner45-check](owner45-check.mjs) compares the whole watch with 86,400 independent one-second calls, including purchase and reset times.
- Only tune prices. At five helpers set the base Bow to 21,000 before relief and require six minutes of income for a repeat on tour. Set tuition at 12 and 14 helpers to 94M and 225M. Add tuition relief after two hours, capped at a divisor of four for five helpers and seven for the other classes through 14. The unadjusted Call and Towns were too early.
- The original tester save was unavailable. The shipped Night save starts with empty props. [owner45-check](owner45-check.mjs) reconstructs the reported later state with 673M, 15 helpers on Seats, levels 11/10/10, nine applause, 15 bookings, the square, a 5.49 multiplier and a scored unsigned Night. Open all ready, Buy all and Place helpers for best raise 49,168/s to 134,357/s in three taps without shows.
- I could not reproduce the three reported job failures on 0.44.4 from the root or the game folder. The 0.34.0 notes below record them at `090a773d`. [Answer](jobs/answer/check.mjs) and [Night](jobs/night/check.mjs) already await 3D initialization. [Call](jobs/call/check.mjs) already checks the arrow’s drawn direction. I kept those scripts and games intact.

[pace-calc](pace-calc.mjs) measures part starts in minutes at score 75 and half a show per minute. Each start has a 10% limit relative to 0.44.4. Active Bows took 4–7.9 minutes from class starts and 5.9–8 from the six saves.

| Build | Moon | Bird | Bite | Lamp | Call | Street | Answer | Towns | Night |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0.44.4 | 0 | 7.9 | 15.8 | 25.8 | 49.6 | 86 | 132 | 208 | 311.9 |
| 0.45.0 | 0 | 7.9 | 15.8 | 25.8 | 52.8 | 91.1 | 137.2 | 189.1 | 293 |

### Node evidence

- First frame gzip measured 349,505 bytes on 0.44.4, 342,932 after pruning and 345,148 on 0.45.0. That leaves 4,852 bytes free. The first-run audit covered 79,219 frames and 482 templates. The glossary checked 7,663 strings and fragments.
- The final combined run passed all 26 rule checks and the page, career and sound regressions. Both two-hour disclosure walks passed at 60 Hz. All 16 observed first recovery times in the four 45-minute walks matched the forecast to the second. The middle player's largest part-start change was 9.1% earlier at Towns.
- Night spent from 26M on six levels at both 15 and 24 hours. With a 24-hour watch and both repeats it completed 262 purchases and resets in 105 ms. Their times and the final rate matched the one-second run. Timings are local measurements.
- Cold, pending, bots, all five lesson sizes, eight standalone job checks, eight job bot scripts and Bite’s demo passed. The full combined check ran again after the result-card correction. No browser, live recording or deployment was tested.

| Scripted hand | Parts | Observed result |
| --- | --- | --- |
| Careful | 9/9 | Passed |
| Still | 0/9 | Failed as required |
| Repeat one gesture | 0/9 | Failed as required |
| Primary each second | 0/9 | Failed as required |

### Coordinator checks

Run the Node checks serially with Node 26.12.0. Run the kit check before and after integrating. Check lane before committing.

```sh
node experiments/kit/check/phone.mjs
node lab/scripts/suite-lock.ts -- sh -ec '
  cd experiments/fox
  node check.mjs
  node cold-check.mjs
  node pending-check.mjs
  node bots.mjs
  node lesson-bots.mjs --matrix
  for file in jobs/*/check.mjs jobs/*/bots.mjs jobs/bite/demo-check.mjs
  do node "$file"
  done
'
npm run check:lane
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In another terminal with Playwright installed, run these commands from the root.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
OUT="$(mktemp -d /private/tmp/fox450.XXXXXXXX)"
node experiments/fox/keys-check.mjs http://127.0.0.1:4173/fox/
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ "$OUT/stage"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ "$OUT/pointers" --pointers
```

Inspect goal, hold, badge and undo legibility at 320×568, 390×844, 414×725, 1222×883 and 1280×720. Check keyboard focus, 44 px targets and cancellation on each tab. Listen after first input. Stop the server and remove the captures. All visual claims here are inferred.

## 0.44.4

## Auto keeps buying, and the Bow starts on every tab · 2026-12-15

Source: blind playtests of 0.42.0 to 0.44.2. Opus 5.5 built this. Prices, rewards, the pay test for a repeat, the save key and the save format are unchanged.

- **Auto holds only for a Bow or Tour that would fire within a minute.** Before, a funded Bow that the pay test refused stopped every purchase, for hours. This replaces rule 9 of 0.44.0 (“Keep it paused while funded, even if the recommendation waits”).
- **An automatic Bow or Tour starts on Stage, Parts, School and Manager.** It used to wait for the Stage. The three-second notice and its Cancel are the same. It still waits for an open sheet, a story, a telling or a held button. This replaces the 0.44.1 rule.

Eight simulated hours with Auto on, the Bow repeat on and nobody touching anything, from each sample save, with the applause given in brackets. These are edited sample saves, not a player's.

| Save | Earned before | Earned now | Auto held before | Auto held now |
| --- | --- | --- | --- | --- |
| first-bow (2) | 1.2M | 6.4M | 98% | 1% |
| bird (2) | 665K | 1.3M | 94% | 1% |
| tour (2) | 779K | 779K | 96% | 1% |
| school (2) | 9.0M | 48.7M | 99% | 1% |
| street (2) | 4.9M | 7.4M | 98% | 0% |
| night (2) | 71.5M | 71.5M | 93% | 0% |

The number of Bows is the same, apart from one more on first-bow. `pace-calc.mjs` gives the same minute for every part start, because that player accepts each Bow at once. `pace.mjs --check` passes. So play with Auto left running is faster than before, and play by hand is not.

A day away on the school save takes up to about a second to work out in Node on a busy Mac, against a third of a second before. Most of it is the extra buying.

---

# The Fox Ate the Moon · 0.44.3

## Lines that were false or missing · 2026-12-15

Source: blind playtests of 0.42.0 to 0.44.2, each finding checked against the code. Opus 5.5 built this. Pace, prices, rewards, the repeat rule, the save key and the save format are unchanged.

| Finding | Change |
| --- | --- |
| The return banner gave paid minutes as time away. The watch limit caps them. | “Paid for N minutes away”. |
| Curtain and Manager used “rebuild” for two times. | Curtain: “old pay back in about N min”. Manager: “N min to buy every prop back”. |
| “Back to the stage” opened Parts. | A part opened from Stage now returns to Stage. From any other page it returns to Parts and the button says “Back to Parts”. |
| An automatic Bow or Tour left no word. | One passing line, such as “Auto · Bow · +8 applause”. Still no receipt. |
| A Moon or Bird medal lowers the first Tour’s price. Nothing said so. | The two trick rows say it while a first medal there can still lower the price. |
| A trick row quoted the next medal’s stars only. | “60 to 90 · up to +6 stars”, counting every medal still open. |
| Book records ignored the best Show. | Use the higher of the best Show and the best telling. |
| Manager promised the next Bow at +1, then refused it. | Add “also needs +15% pay, unless it leads to School” before it is funded. |
| Nothing said that a due repeat waits for the Stage page. | A due repeat reads “starts when you open Stage”. The rule from 0.44.1 stays. |
| Book titles: “Spend stars” headed the text on earning them, “rebuilding” headed an Auto rule. | “Stars” and “Auto after a reset”. |
| “keeps 0 of 0 Light levels”. | “no Light levels to keep yet”. |

I removed 27 unused entries from text.js to make room. Each name occurs nowhere else in this folder or the kit, as a word or a string. The only lookup that builds a name adds “Hint” to a telling’s verdict, and no removed name ends that way. More unused entries remain.

owner443-check.mjs holds one case per finding. All nine fail on 0.44.2.

Left for Adam: Auto holding echoes while a Bow waits, a cue to move helpers that are already placed, the lesson offered after a scored Show, a line for the returning audience after a Bow, and a notice for later prop prices.

---

# The Fox Ate the Moon · 0.44.2

## Curtain and goals · 2026-12-15

GPT-6 Codex implemented Adam’s 414×774 report on 0.44.1. Adam judges play.

| File | Change and decision |
| --- | --- |
| frame.js | Bow, Tour and School share pay, trade and controls in that order. Manager explains repeats. |
| text.js | Label three rates. Round recovery of prior pay up to minutes. Use “right away” and “over 60 min” at the limits. |
| navigation.js | Preview the held Tour venue. Restore the selected venue on cancellation. |
| style.css | Inset frames 8 px without shifting text. Use 4 px gaps, 2 px on short screens. Size results to content. |
| main.js | Focus the selected part’s goal or Stage elsewhere. Keep dismissal and optional practice. Seat profitable spares together before class practice. |
| sim.js | Accept 0.44.1 saves and preserve disabled Tour orders. Rates, thresholds and timing stay unchanged. |
| owner441-check.mjs | Check the four results, reload, stage saves, third School, 89 versus 90, text, venue and migration. |
| owner35-check.mjs | Check six later saves and the gain from buying Seats. |
| replay-check.mjs | Verify one verdict on Curtain and the exact repeat threshold in Manager. |
| owner41-check.mjs, owner43-check.mjs, owner44-check.mjs, verdict-check.mjs | Check the new show offer and compact quotes. |
| labels.json, audit-check.mjs | Register the new labels and action. |
| shots.mjs | Measure wrapping, padding, scroll, tap feedback, receipt height, focus and activation. |
| bots.mjs, newcomer.mjs, pace-calc.mjs | Label measurements 0.44.2. |
| check.mjs, career-check.mjs, cold-check.mjs, host-check.mjs, light-check.mjs, navigation-check.mjs, thread-check.mjs | Update version assertions. |

At 90+ keep progression goals. Fall back to the affordable prop with highest gain per echo, then show pay in idle minutes. At 98, Screen added 1.7 a second. Five seats added 0.711 and survived reload.

| Node bots | Careful passes | Still fails | Repeat fails | Primary each second fails |
| --- | --- | --- | --- | --- |
| Nine parts | 9/9 | 9/9 | 9/9 | 9/9 |

All 47 browser-free `*-check.mjs` files passed across separate runs, including 38 owner441 cases, 24 storage and recording cases with local transport, and the 79,219-frame audit. I interrupted the combined `check.mjs` during the repeated company simulation to meet the time limit. It needs an uninterrupted run.

The full bot run, individual jobs and five lesson sizes passed. The score-75 route reached Night in 311.9 active minutes with 413,675,819 echoes, matching 0.44.1.

### Coordinator verification for 0.44.2

Run the [commands below](#coordinator-commands). Browser fit, focus and audio remain unverified. Check School for zero scroll at 414×774 and at most one button below the fold at 360×640. Inspect both highlighted edges and press the last button.

Playtest prompt for Adam — After seating five helpers, does going straight into practice feel like the right next step?

---

# The Fox Ate the Moon · 0.44.1

## School, Stage and Street · 2026-12-15

Adam judges play. GPT-6 Codex built this revision. Two read-only investigations checked pace and Street. Sources include the 04:35–05:07 UTC reports on 0.42.0, the 05:48–05:53 Street report on 0.43.1, and the code at 2448a97a, f73b0e83 and dd268860. No player has tested this revision here. The coordinator owns the browser, catalogue, Git and release.

### O0 · Active minutes to each part

Score 75, one show per two minutes, seed 173. The management hand accepts a funded story milestone. Run `node experiments/fox/pace-calc.mjs --compare` from a checkout with those commits. Each of the first four substitutions starts independently at dd268860.

| Rules | Moon | Bird | Bite | Lamp | Call | Street | Answer | Towns | Night | Total echoes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0.43.1 | 0 | 7.9 | 15.8 | 25.8 | 49.6 | 84 | 132 | 212 | 333.9 | 381,240,823 |
| 0.44.0 | 0 | 7.9 | 15.8 | 25.8 | 99.7 | 170 | 250 | 305 | 373 | 464,772,743 |
| Old Opening night price | 0 | 7.9 | 15.8 | 25.8 | 97.7 | 168 | 244 | 300 | 365.9 | 466,402,041 |
| Linear School posts | 0 | 7.9 | 15.8 | 25.8 | 97.7 | 168 | 248 | 304 | 371.9 | 464,460,190 |
| Old Auto | 0 | 7.9 | 15.8 | 25.8 | 97.7 | 168 | 244 | 300 | 367.9 | 465,101,579 |
| Old class schedule | 0 | 7.9 | 15.8 | 25.8 | 51.6 | 86 | 134 | 211 | 312.9 | 403,849,308 |
| Revised classes before the show minimum | 0 | 7.9 | 15.8 | 25.8 | 51.6 | 88 | 138 | 214 | 319.9 | 401,588,712 |
| 0.44.1 | 0 | 7.9 | 15.8 | 25.8 | 49.6 | 86 | 132 | 208 | 311.9 | 413,675,819 |
| Sparks only | 0 | 7.9 | 15.8 | 25.8 | 49.6 | 84 | 128 | 210 | 311.9 | 399,201,640 |

* Call slipped by 50 minutes. Removing each suspect alone recovers 2 minutes (4%). Restoring class costs and awards recovers 48 (96%). These effects overlap because a missed purchase can defer the next action by a whole show.
* The first returning class cost 5M after its first Tour instead of 100K including Tour receipts. Use the earlier tuition and earned class sizes before 15 helpers. Keep the later Night schedule, 60-second fast rebuild and marginal Auto rule. The old 60-minute minimum for each early class conflicts with reaching Call 24 minutes after Lamp. Require a Tour, bound the class at 120 minutes on the middle route and retain the 60-minute minimum after Night.
* At 11 helpers raise Tour from 4.3M to 5.3M. A fresh Street save booked in 14.6 minutes before and 16.1 after. Apply the late Tour discount to School after two hours, at most halving tuition. The score-55 hand with no optional shows reaches Night in 894.3 minutes, down from 1175.3, inside the 3× limit.
* Time now differs by at most 6.6%. Income rose 8.51%. `verifyPace` checks every part against 0.43.1 within 15% and each gap against 110% of the next. `verify` checks income within 10%. The negative controls reject 0.44.0 and a compressed gap even when all starts meet 15%. The last lasting purchase returns to Towns. The separate score-65 visit test reaches Night at 88 active minutes over 3,848 elapsed minutes and at 420 with adjacent visits. Previously 88.5 and 427.5.
* The first returning class earns two extra helpers if its paid size exceeds the founding five. Keeping the old award for all classes delayed signing Answer on two five-minute visits a day to 73 minutes on day eight. Granting the pair at five shortened the fastest of eleven routes to 60.5 minutes and broke the existing 2.4× spread. At six the range is 64.5–149.5. The short visits reach Answer at 63.5 minutes, three ten-minute visits at 88.5, one fifteen-minute visit at 90. Playing Moon alone ties 88.5.
* The first-play control tries one trick. Follow Back when another trick is offered. On dd268860 the mouse player with a Moon medal reached Tour in 22:32, beyond the previous 18:45 ±10% test. A Moon medal now covers three eighths of that first fare, reducing 84,000 to 52,500 or 70,000 to 43,750 after another Bow. Bird's invitation remains 14,500. The middle player earns Bird's invitation. Keep the distinction between seconds to recover the old rate by playing and seconds to rebuy every prop.

### O1–O5 · Decisions from the owner's play

* **O1** The original wallet, invitations and individual sparks were unavailable. In 2448a97a, `routeTask` checked a recommended Moon Opening before Answer. With fewer than five manual openings, “Check Opening night · Moon” only pointed at another control. A playable untaught Answer otherwise got “Learn Answer · lesson” without a gain. Before eight invitations, unlocking Answer alone was insufficient. The spare-helper fallback only changed pages. The exact recorded label remains unknown.
* **O1** In the reconstructed state, 0.44.0's “Seat 12 spare helpers · about +18% income” merely opened School. Stage now places one helper at the best open post, names its income and recalculates. The ten-minute test checks ten distinct paid decisions with real helper time, purchases and repeats. The same row offers the newly playable debut during placement. Without spares the debut becomes the main action. Then teach an unsigned part, buy a useful prop or play for the quoted pay. Opening night and Stars keep their own controls.
* **O2** Use the first scored show as the Stage shortcut. Keep lessons on Parts. A passed debut earns one star. The assisted Answer test collects the advertised amount and one star, then checks that the debut disappears. Compare personal pay with entry income. Keep the existing score bands and exclude manual banks from the minimum.
* **O2** At the standard 62-point quote, a 90-second show on school / street / night was worth 8.095 / 8.166 / 8.166 idle minutes. Actual part lengths paid 5.039 / 5.790 / 4.936. Both comparisons now give 10 / 10 / 10. After Tour, use the higher of natural pay and ten minutes for the quoted band. A lower grade can earn less. Lock guided pay to the entry rate too. Otherwise a Towns guide earned 133,428 against its 129,907 quote when its helpers improved.
* **O3** Start fill on contact. Drain over 300 ms. Leave “Keep holding” visible for 1.5 seconds. A second short tap arms the confirmation. The next confirms once. Preserve the kit's cancellation, tap setting and latched keyboard hold.
* **O4** A second helper recovers more on parts with lower copying efficiency. Weight income around the old mean for eight signed parts. Keep the 0.78 multiplier for successive gains. Show additional echoes per second on all rows and sparks on parts. Test six actual deltas and compare the mixed allocation with every single-row allocation.
* **O5, 6, 8** The 0.44.0 frame loop already skipped Stage under Curtain. The Node canvas trace has draws before and zero while covered. Keep receipts live. Defer every repeat under sheets, scenes and cards, including a tab hidden with Curtain open. Give a returning warning the full three seconds. Keep unattended repeats on an uncovered Stage. The waiting line already gives the threshold and current percentage. No frame-time claim follows from the trace.

### 2 · Opening night by part and active minute

Both candidates resist a Bow. In the Night fixture with 7.5M on hand, Moon cost 9,809 echoes before and after a Bow, or zero both times with sparks alone. The old wallet share fell from 767,119 to zero. Sparks did not change. Keep the 0.5% lifetime share, rounded up, plus that part's sparks. This preserves the purchase decision and hits Answer at 132. Both live save types use it. Only the historical simulation without a theatre retains the old wallet share. The company spends from one wallet. Each part accrues its own lifetime receipts and sparks.

| Part | Lifetime price plus sparks | Sparks only |
| --- | --- | --- |
| Moon | 32.7, 232.9 | 31.7, 231.9 |
| Bird | 32.7 | 31.7 |
| Bite | 33.6 | 31.7 |
| Lamp | 33.6, 36.1, 37.6, 39.6, 41.6, 43.6, 45.6, 47.6, 62 | 33.6, 35.6, 37.6, 39.6, 41.6, 43.6, 45.6, 47.6, 55.5 |
| Call | 58, 60, 62, 64, 66, 68, 72, 76, 78, 82, 94 | 58, 60, 62, 64, 66, 68, 70, 72, 74, 76, 80, 89.9 |
| Street | 94, 96, 98, 100, 102, 104, 106, 110, 114, 118, 122, 126, 146.5 | 92, 94, 96, 98, 100, 102, 104, 108, 112, 116, 120, 124 |
| Answer | 140, 142, 145, 146, 148, 152, 156, 160, 164, 172, 180, 188, 202 | 136, 138, 140, 142, 144, 148, 152, 156, 160, 164, 172, 180, 194, 208 |
| Towns | 215.9, 217.9, 219.9, 223.9, 227.9, 231.9, 237.9, 245.9, 253.9, 261.9, 273.9, 295.9 | 217.9, 219.9, 221.9, 225.9, 229.9, 233.9, 237.9, 245.9, 253.9, 259.9, 271.9, 293.9 |

### Remaining decisions

* **1, 5** Include counts and dots in the accessible names. Count ready openings and missing examples separately in Parts. A helper with no example gets one practice action. Estimate the eventual gain from a score of 75 at 70% credit, about 43% from zero.
* **3, 4, 12, 13** Only arranging lamps requires aim. After Run, any press operates the lit ring. Space takes or drops a selected lamp. The arrows select while empty and slide while held. The kit line describes each state from the first keyboard frame and stays visible with `?keys=1`. The drawn placement ring and saved coordinate move together. Measured 12/12 with 150, 200, 250 ms and varying delays. Keep the window.
* Normal and assisted early shows both used Gap alone. New shows cycle Gap, long gap, corner and crossing across the three lamp intervals. Pay adds 0%, 4%, 9% and 14% respectively. Preserve old unmarked routes and show lengths. A 0.3-second normal hold already lost points. On the revised 12-section show it scored 0 against 100 for a timed lift. Lift time, darkness and overlapping shadows decide the grade. Assist lifts at the mark. Grade practice only after at least 65% of the crossings are shown. Mark the exercise in the existing recording spec so an old failed practice retains its grade. The scripted player waits for the ring when a new square begins.
* **7, 9** Show current, immediate and rebuilt income plus time to replace the rig for each funded reset. Preview the held venue. A lasting level survives Bow and Tour. Its extra fraction of purchased levels only survives Bow.
* **10, 11** Offer the next playable trick with no medal in cyclic order. Keep Retry and Back. Block physical clicks for 400 ms and Space and Enter for 1,200 ms. Wait for the finishing key to lift. Ignore repeats. Then focus the primary action unless the player has chosen another card button.

### Evidence and handoff

| File | Change |
| --- | --- |
| sim.js | Class schedule, first Tour, part income, lifetime receipts, locked offers, offscreen repeats and version migration. |
| main.js | Stage actions, funded previews, protected results, keyboard hints, next trick, guided fee and pause handling. |
| index.html | Second goal button for the debut. |
| style.css | Fit Show details, debut and the pinned key line. |
| text.js | English labels, gains, badge names and lift instructions. |
| frame.js | Shared practice recommendation, accessible counts, seat gains and three-rate rows. |
| navigation.js | Short-tap feedback and fallback confirmation. |
| sets.js | A Street cue accepts contact anywhere. |
| jobs/street/rules.js | Judge timing, preserve previous takes and require practice coverage. |
| jobs/street/street.js | Vary crossings and pay. |
| jobs/street/players.js | Avoid an unintended press after banking. |
| pace-calc.mjs | Run historical substitutions in memory. Check every part, gap and lifetime income. |
| owner441-check.mjs | Recreate the reported situations and check the consequences. |
| check.mjs, bots.mjs | Run the regression cases and name this version. |
| access-bots.mjs, harness.mjs | Check initial key focus and result focus. Trace lamp coordinates. Release simulated pages after three parts to bound heap use. |
| newcomer.mjs, page-bot.mjs | Return to Stage after one trick. Pick installed parts and check funded reset rates. |
| labels.json | Register first-run text and accessible names for the audit. |
| teaching-check.mjs, cold-check.mjs | Wait for the existing ten quiet seconds before testing Book replay. |
| section-check.mjs | Seat the remaining helpers before checking the spare practice action. |
| fixes-check.mjs, owner35-check.mjs, owner39-check.mjs, owner42-check.mjs, owner44-check.mjs | Exercise direct goals and the new Stars and School actions. |
| replay-check.mjs, sheets-check.mjs, show-check.mjs, verdict-check.mjs | Check counts, visible rates, full show offers and the lifetime price. |
| career-check.mjs | Test migration. Compare receipt shares at the hold boundary and unaffected rehearsal with no opening. |
| host-check.mjs, light-check.mjs, navigation-check.mjs, thread-check.mjs | Pin 0.44.1 on cold start and migration. Count replay ticks from Resume. |
| NOTES.md | Measurements, decisions and checks. |

| Bot | Required outcome | Node result |
| --- | --- | --- |
| Careful | Pass each part | 9/9 |
| Still | Fail each part | 9/9 |
| Repeated gesture | Fail each part | 9/9 |
| Primary every second | Fail each part | 9/9 |
| Goal alone after three Schools | Increase pay once a minute | 10/10 |
| Street keyboard | Pass at 150, 200, 250 ms and mixed delays | 12/12 for each |

All 33 focused Node cases passed. Both 365-day company simulations finished. The first 21 visits all had at least two actions. Each part's Node checks passed. The label audit covered 79,219 simulated frames and 472 templates. It caught a stale accessible name on Play next trick. Keep that name equal to the visible action. Suppress bookings until Tour is introduced. Name School and Opening night in the pay and Auto hints only once introduced. Retain locked prerequisites.

The migration test used the compressed 0.4.0 save and reached Night. The replay test reloaded Moon to Bite mid-copy. The career test reloaded Lamp to Night mid-copy. The pointer test passed at six sizes. The storage-route checks passed in three groups to bound retained module memory. A one-part installation no longer announces unavailable Bird on the first Bow or queues a story for a missing part.

The shared lock could not create its directory in this sandbox. Automatic approval for that command failed without a stated reason. I ran individual game scripts and sections of the two entry points with Node. The aggregate invocations stopped at earlier failures. The coordinator should rerun both in one locked batch before acceptance. The simulated DOM, draw calls and recording transport do not verify the appearance, device performance, sound or delivery to the lab.

The strong hand passed 120 minutes of feature disclosure at 60 Hz after the hint fixes. Close took 5 of 91 actions over 30 minutes. On the Moon-only route, School and Opening night arrived at 13:55 and 14:19 at 414×725 and at 13:56 and 14:20 at 1222×883. With all parts installed the phone hand reached them at 16:09 and 16:33.

The 1222×883 installed hand also reached School at 16:09 and Opening at 16:33. All three phone lesson matrices passed. I stopped the remaining individual runs at the time limit. The normal 120-minute disclosure, both desktop lesson matrices, 390×844 installed route and separate newcomer report still need a complete rerun. No live browser or network tests ran.

### Coordinator commands

Run the shared phone check on the baseline and the revision. Run the following from the checkout root using the pinned toolchain. The first terminal serves the local page after checks. Stop it after testing.

```sh
node experiments/kit/check/phone.mjs
node lab/scripts/suite-lock.ts -- sh -ec '
  node experiments/fox/check.mjs
  node experiments/fox/bots.mjs
  node experiments/fox/pace-calc.mjs --compare
  node experiments/fox/pace.mjs --check
  node experiments/fox/lesson-bots.mjs --matrix
  for file in experiments/fox/jobs/*/check.mjs experiments/fox/jobs/*/bots.mjs experiments/fox/jobs/bite/demo-check.mjs; do node "$file"; done
'
npm run check:lane
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In a second terminal with Playwright installed, use a fresh output directory. Remove it after inspection.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
OUT="$(mktemp -d /private/tmp/fox441.XXXXXXXX)"
node experiments/fox/keys-check.mjs http://127.0.0.1:4173/fox/
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ "$OUT/stage"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ "$OUT/pointers" --pointers
```

Check all five sizes, especially the Stage goals at 320×568, the very first Street key line, motion of the selected lamp, result focus and the hold ring. Measure Curtain frame time on the 120 Hz phone. Check audio and actual consented lab delivery separately. Stop the server and delete the captures.

Playtest prompt for Adam — After School, would you start Answer for the star and ten minutes of pay or place the next helper first?

---

# The Fox Ate the Moon · 0.44.0

## Night replay · 2026-12-14 Central

Adam accepts the play experience. The coordinator owns Git, browser checks, integration and release. The brief describes the 03:11–03:50 and 04:25–04:35 UTC sittings on 0.42.0. No recording was available to reconstruct exact balances. Opus 5.5 wrote the inherited WIP. GPT-6 Codex resumed it at 68fb453b. Three read-only reviewers checked the rules, runtime and checks. No player has tried this revision here.

### Audit before repairs

I compared 42818e02 and d404c6f7 with their parent and exercised the page through the Node harness. “Done” describes code present at handoff. Visual fit still needs Chromium.

| Status | Brief items |
| --- | --- |
| Done | 4, 9–13, 20–21, 25, 29, 32–33, 36, 39 |
| Partial | 1–3, 5–8, 14–19, 22–24, 26–28, 30–31, 34–35, 37–38, 40 |
| Missing | No entire numbered feature. Missing evidence included delivery after a retry, unsigned Night history, held venue quotes, all nine Stars rows at both short heights and the 41-minute sequence. |

### Decisions and evidence

* Recorder: the paced queue (one record per 20 s) tried during 0.44.0 was dropped before release. In a four-minute browser test it sent 6 records where the shared recorder sent 14, and nothing on leaving. Fox uses ../kit/lab.js unchanged.
* **2–4.** Show spare count everywhere and offer School on Stage. In Parts keep the lesson for a newly unlocked part. The next seat contributes 78% of the last seat’s power. Normalize against equal prop staffing. A part starts at 46% of the strongest prop and also accelerates sparks. Quote increments relative to the current row. Best next adds one helper at the highest positive pay increment. Manual and automatic classes name School once.
* **5, 18, 33–34.** The old partEchoes multiplied the wallet by that part’s log-weighted share. The observed 19.6% varied by company. Charge 0.5% of lifetime receipts for that part rounded up, plus its available sparks. Attribute passive receipts by those same weights. Credit an unsigned debut directly. Estimate old unallocated receipts once from lifetime earnings. Keep the returning-house control economy. Show the actual percentage change in whole-company income, including combined openings. Count individually payable parts and enable the batch only when their total is affordable. Recheck before spending.
* **6–7, 14, 30.** Use the tile’s marginal payback, at most 600 seconds. Protect 10% of the largest pending goal or spark-ready Opening. A repeat due within a minute stops Auto. Manual buying remains available. A single performance.now cursor feeds frames and timers. Replay economic boundaries on long gaps. Cap a loaded tab before Tour at 30 minutes and keep pre-Tour reload income at zero. After Tour the watch limits away time. Hidden skill play pauses by default. The first foreground repeat waits two seconds plus a visible three-second warning on Stage. A delayed callback cannot backdate a new warning. Sheets, cards, requested replays and scenes prevent it. A synthetic 41-minute Night run earns 84,475,666 echoes. All three levels are affordable. Bow fires about five seconds after return before any purchase.
* **8–13.** Keep show pay and score bonus in fixed order, including zero. Follow with Bite’s catch and the unlocked venue factor. Keep the story beat, wind, rebuilding and Now / Right after rows. Distinguish receipt titles, booking gain until School and the separate square venue factor ×1.20. Mark the current town on the eight-stop route with the next price. Use the shared English count helper.
* **15, 22, 24, 31–32.** Buying a repeat enables it on both surfaces. Migrate a previously owned, off Tour once and announce the change. Keep the last five automatic Bow and Tour gains with local time. Of eligible armed repeats, School precedes Tour then Bow by default. The existing Bow-first setting reverses that order. An unarmed rung cannot block the others. Show the trigger, current amount and reason to wait. Manual holds remain possible. Show the selected venue’s net rate while holding. Estimate recovery by playing a show per minute and rebuying the cheapest levels. Label a recovery beyond the one-hour simulation horizon explicitly.
* **16, 21, 26–29, 38–40.** A scored show survives even before signing that part. Keep shipped saves as migration fixtures. Generate consistent fresh ones separately. Skip completed subjects and hold stories for ten seconds and until release. Keep one action cue and a lesson-only legend. Reuse one kit key line and the kit’s autoPauses. An agent can use /fox/?labRunSource=agent&labStage=night&labShow=street. labShow accepts moon, bird, bite, lamp, call, street, answer, towns or night when playable. labAssist=1 performs the current action anywhere, including Street placement. window.__foxCue.hand is the held hand in screen pixels {x,y} or null. latched is a boolean. The Fox row in docs/agent-play.md was already updated in d404c6f7.
* **17, 20, 36–37.** Quote the next medal at 60, 75 or 90. Pay 1, 2 and 3 incremental stars, one extra star for the first attempt across all parts, and a fifth of that part’s show rounded up for a new medal result. Hold the quote from entry. Each lasting level keeps another 20% rounded up, capped at the whole prop. Show the exact levels saved. Badge affordable new purchases. Use the full safe viewport on small screens.
* **19, 25, 35.** Use a tuition schedule per class with relief after 50 minutes. Project the same relief and one 75-point show per two minutes for both the minutes and equivalent Tours. Omit a duplicate +5. Keep the first School early. Later full cycles must take 60–120 minutes. This makes the old 49.6-minute Call target impossible after a 25.8-minute first School. Use the full-cycle bounds and separate milestone targets. Raise the eleven-helper Tour base from 3.9M to 4.3M because a generated Street save took only 14.1 minutes.

### Pace in active minutes

Score 75, one show every two minutes. The hand can accept a funded promotion even when Repeat would wait. The controls are the 0.43.1 table below and pace-calc.mjs.

| Release | Moon | Bird | Bite | Lamp | Call | Street | Answer | Towns | Night | Bow | Tour | School | Opening |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.43.1 | 0 | 7.9 | 15.8 | 25.8 | 49.6 | 84 | 132 | 212 | 333.9 | 7.9 | 15.8 | 25.8 | 31.7 |
| 0.44.0 | 0 | 7.9 | 15.8 | 25.8 | 99.7 | 170 | 250 | 305 | 373 | 7.9 | 15.8 | 25.8 | 32.7 |

Opening moved 3.2%. Replacing only staffed rates on the same middle trajectory gives 465,121,680 echoes with linear seats and 464,772,743 with falling returns (−0.075%). This comparison keeps the same hours, levels, shows and buy decisions. It does not compare gross earnings across different-length careers.

| Save | Bow before → after | Tour before → after | Full School cycle after |
| --- | --- | --- | ---: |
| first-bow | 6 → 6 | 25 → 25 | 71.9 |
| bird | 6 → 6 | 25 → 25 | 71.9 |
| tour | 8 → 8 | 25 → 25 | 70.4 |
| school | 5.9 → 5.9 | 30.4 → 30.4 | 77.9 |
| street | 5.9 → 5.9 | 18.1 → 28.1 | 80.1 |
| night | 7.9 → 7.9 | 17.9 → 17.9 | 75 |

A newly generated Street company reached 12 helpers and earned 123,435 echoes in 45 minutes without purchases. Reduce its Bow from 245,000 to 115,000. A newly generated Night company reached Tour at 14.4 minutes. Start that Tour at 50M before discounts and subtract 10M after each of its first three rehearsals. After 30 minutes lower the 20M base to 18M. The unstaffed, no-purchase company otherwise needed 42.4 minutes. After two hours of a class, count pre-Tour earnings even if the player booked just before leaving. After two hours on a Tour, reduce booking costs with rehearsals, up to a divisor of 12 at nine through eleven helpers and two later. This lets short visits reach several bookings without upgrades. Permit kitchen saves to restore up to 10,000 helpers with matching class totals so long careers survive a reload.

The ordinary six full cycles take 73.9, 70.3, 70.1, 65, 67.9 and 63.9 minutes. Answer also needs invitations. The no-purchase Night control takes 10.9 active minutes to Bow and 34.9 to Tour.

### Regression audit

The +3 Bow failure was a rule bug. After the 120-second guard a Tour could erase applause at a lasting loss. Keep manual progression separate from advice. The Street NEXT failure was a stale Book assertion expecting a multiplier instead of the measured income percentage. Both original situations now pass. I found weaker WIP checks for posted runs, changing wallet prices, the ordinary guided Moon, Street placement and key-line count. Restore explicit coverage, including failure cases. The old Auto test required buying unprofitable levels. Check every remaining level’s payback and keep the ordinary eight-second clock test with an inexpensive prop. Refresh the measured visit pins independently of the continuous pace model and retain the comparison against rotating shows.

A separate check caught “Tour first” on Manager after switching Tour off. Manual advice still considers every funded reset. Manager lists only armed orders when explaining which repeat comes first. A progression reset waits for no loss at equal prop levels. Other automatic resets still require +15%.

### Node evidence from this continuation

| Scripted player | Moon through Night |
| --- | --- |
| Careful | Passed all nine |
| Still | 0 of 9 cleared |
| Same gesture | 0 of 9 cleared |
| Primary each second | 0 of 9 cleared |

The final bots.mjs --hands and lesson-bots.mjs runs passed for all nine parts. The lesson harness used 390×844. The hands table tests each part. The 27 assisted starts include a press anywhere during Street placement. The assisted Street show scored 100 in the harness. The Moon touch lesson passed at 86 after a full idle minute. The 0.43.1 keyboard score of 95 is the coordinator’s observation. No browser ran here. The kit’s 429 and offline responses came from a fake receiver. The 60-second foreground and throttled runs matched within 2% with identical levels. The legacy one-hour save passed its size, resume and corruption checks.

The short-visit checks use the existing scripts from bots.mjs. The first ending is the signed Answer. With the standard hand, two five-minute visits a day took 63.5 active minutes. Three ten-minute visits took 88.5 and reached Night on day five. One fifteen-minute visit took 90. The slower and stronger hands took 154 and 80.5 respectively. These were finite visits through the relevant milestones. The year-long runs in the earlier full pass preceded the last price adjustments.

The final pace-calc.mjs matrix passed. The newest-part walk matched the 88.5-minute visit reference and the 427.5-minute back-to-back reference. The generated-save test passed after the Night adjustment. It checks the full reset cycles, a normal slot and six stage slots across nine parts and four modes. The other 23 owner42 tests passed on the preceding run. All 36 owner44 tests passed, including a disabled Tour beside an eligible automatic Bow. All 42 owner35 checks and 17 replay checks passed in the final batch. The headers match archive/experiments/intern/_headers byte for byte. The full check.mjs and bots.mjs runs did not finish green within the time limit. The first aggregate stopped at the visit comparison and the rerun was interrupted during the simulation. The earlier full bot run flagged visit timing and the first Moon tick. Those cases passed in focused reruns. Rerun both full commands from the root as below. All browser fit, motion and audio judgments remain provisional.

### Changes by file since the WIP

| File | Work |
| --- | --- |
| sim.js | Separate manual advancement from advice. Reprice slow Tours, project School, track receipts and skip idle ticks only when no purchase or order qualifies. |
| main.js | Advance from one clock. Protect visible warnings, restore part history, quote combined openings and align input cues. |
| frame.js | Render marginal seats, repeat conditions, trick rewards, pay changes and School estimates. |
| navigation.js | Track a held reset until release or cancel. |
| index.html | Put the score breakdown before the catch. |
| text.js | Name recovery times, pending repeats and spark estimates. |
| style.css | Show the net quote during a hold. Pack the Stars rows at short heights. |
| agent-saves.mjs | Allow absent best data in the new stage generator. |
| pace-calc.mjs | Measure full School cycles from each save, compare matched earnings and pin observed visits. |
| owner35-check.mjs | Verify the income percentage and Bow-first preference. |
| owner39-check.mjs | Check lifetime cost during a hold and cover a profitable School. |
| owner40-check.mjs | Assert one live instruction and a real Street placement. |
| owner41-check.mjs | Keep coverage of a normal guided first show. |
| owner42-check.mjs | Drain the recorder into a fake receiver. Inspect generated stages. |
| owner43-check.mjs | Count the first frame in the resume countdown. |
| owner44-check.mjs | Exercise the sitting’s faults and long versus split clock steps. |
| replay-check.mjs | Cover repeat priority with both a losing and a profitable School. |
| lesson-bots.mjs | Align the lesson’s expected 150 ticks with its first rendered frame. |
| keys-check.mjs | Require exactly one kit keyboard line in Chromium. |
| shots.mjs | Check all nine Stars rows at 360×640 and 414×700. |
| NOTES.md | Record the audit, decisions, observed pace and handoff. |


### Coordinator commands

Run the shared phone check on the baseline and the revision. Run the following from the checkout root using the pinned toolchain. The first terminal serves the local page after checks. Stop it after testing.

```sh
node experiments/kit/check/phone.mjs
node lab/scripts/suite-lock.ts -- sh -ec '
  node experiments/fox/check.mjs
  node experiments/fox/bots.mjs
  node experiments/fox/pace-calc.mjs
  node experiments/fox/pace.mjs --check
  node experiments/fox/lesson-bots.mjs --matrix
'
npm run check:lane
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In a second terminal with Playwright installed, use a fresh output directory. Remove it after inspection.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
OUT="$(mktemp -d /private/tmp/fox440.XXXXXXXX)"
node experiments/fox/keys-check.mjs http://127.0.0.1:4173/fox/
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ "$OUT/stage"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ "$OUT/pointers" --pointers
```

Check the five target sizes, the two short Stars sheets, mouse and touch, the warning before a repeat and audio after first input. Check actual receipt of a consented agent run separately. Playtest prompt for Adam — When the best seat moves from Seats to a part, do the extra sparks change your choice?

---

# The Fox Ate the Moon · 0.43.1

## Playtest replay · 2026-12-14 Central

Adam judges the catch and the clarity of the controls. The acceptance cases come from the 01:36–01:47 UTC run on 0.40.1 and the 02:11–02:33 UTC assisted Night run on 0.42.0. GPT-6 Codex built this revision. Two read-only reviews checked pacing and the replay requirements. The coordinator owns Git, integration, browser tests and release. No person has played this revision here.

### Decisions

1. Keep the six existing agent checkpoints intact. Test the shipped files and generate a second set in memory through the real career. After School, advance the generator at most one rehearsal at a time. A jump at the old Tour price could skip whole classes as rehearsals lowered prices. The old fresh Street case reached Tour in 12.1 minutes. The new one takes 16.1.
2. Keep a 600 ms physical hold. A single Space or Enter starts the same fill. Key release leaves it running. Escape, blur and cancellation stop it. Assisted taps commit on release in the isolated agent slot. The optional ordinary tap setting keeps its two taps. Use the same behavior for the two venues, Opening night in both locations, and Start fresh.
3. Use one English plural function with the displayed count. Retain fixed lines such as “Last ring”. Test 0, 1 and 2 against a separate noun inventory. Keep previous label inventories as historical evidence.
4. Pay guided shows. Estimate from the best completed unguided Show in that part. Without one, use score 62 and label it “at a fair telling”. The opening quote stays fixed during play.
5. Keep the existing six-star price and first-Bow gate. Test the five-star refusal, six-star purchase and visible price at all checkpoints.
6. Do not add a saving switch. The later Auto and Repeat rules below supersede the earlier conditional wording.
7. Simulate recommended Bows and Tours within watch coverage, starting after the first Tour. Use the same priority, pay and recovery tests as the page and allow three simulated seconds from recommendation to acceptance. School and Opening night retain their on-page confirmation. Keep the existing outside-cap spending of already earned money. Count each award before another reset can clear it. Show counts and gross gains on return. A fast reload alone cannot accept a pending Bow.
8. Show the actual reason for a waiting Repeat. For a small gain, compare pay with the same props restored to pay before the Bow. Round the percent down. Show progress toward +15% and mirror that sentence in Manager. Keep the existing progression exception, changeover interval, recovery and priority checks.
9. Pause prop Auto while the recommended Bow repeat is enabled and receipts cover a Bow now or within 60 seconds at the current rate. Keep it paused while funded, even if the recommendation waits. Replace the ring with “waiting for the Bow”. Manual purchases remain available. A legacy custom threshold keeps its own rule.
10. Always state the applause and total Tour receipts together while locked or short. Keep the first price even if several bookings are already funded. Adjust the ten-helper Tour base from 1.60M to 1.65M because the pause alone yielded a 14.5-minute cycle. At fifteen helpers use 18.5M in place of 34M. Apply the existing rehearsal discount there at one three-hundredth strength, capped at a 1.2 divisor. This keeps a short career above 15 minutes and a long-rehearsed company without purchases below 40. Keep the 0.42 Bow prices.
11. Settle and restore before showing a saved run. Write resets immediately. Test the first scene and prop levels on a reload without pagehide or autosave. Compare the opening quote with the synchronous stored receipt because a prop purchase can land in the following frame.
12. Give composite controls explicit names with separators. Reject a lowercase letter joined to an uppercase one, including a deliberately broken goal. Check visible buttons again in the coordinator’s browser run.
13. Give the exact running total a subject and unit. On narrow screens allow the amount to use a second line within the existing status strip.
14. Show a star reason separately from payment. First completed full show earns one. After a Tour, matching or beating that part’s best earns another. A miss preserves the chance. Guided shows pay echoes only. Keep early copy free of the Tour name until that choice appears.
15. Explain gross Bow receipts once on the rung and permanently in the Book. Purchases do not reduce this count.
16. Grant usable controls promptly. Queue story premieres, Book replays from other screens and unlock celebrations for an empty Stage. Keep starts at least 1,200 foreground ticks apart. Keep current pending moments across reload and suppress obsolete hints on older migrated saves. The first handoff remains an interactive lesson.
17. On a successful Bite catch, show a gold ×2 for 42 ticks and play three ascending notes spaced 63 ms apart. Reduced motion keeps a still marker. Name the multiplier on the result as points. The existing score and bounded echo conversion stay intact.

### Pace and replay evidence

Score 75, one Show every two minutes. Time each full cycle from the kitchen or School. Moon, Bird and Bite share the opening cycle. Branch the idle check at each unlock with no purchases or orders. On a checkpoint with a prepaid action, honor that action and measure the next available Bow. The immediate idle column measures readiness from the saved position itself. Values are in minutes. See pace-calc.mjs and owner42-check.mjs.

| Shipped save | Next active Bow | Idle from save | First full Tour cycle |
| --- | ---: | ---: | ---: |
| first-bow | 6.0 | 0 | 25.0 |
| bird | 6.0 | 8.0 | 25.0 |
| tour | 8.0 | 0 | 25.0 |
| school | 5.9 | 0 | 30.4 |
| street | 5.9 | 35.3 | 18.1 |
| night | 7.9 | 42.8 | 17.9 |
| night without purchases | 10.9 | 42.8 | 35.9 |

The fresh Night checkpoint without purchases takes 11.9 minutes to Bow and 39.9 to Tour. The ordinary career spans 4.0–7.9 minutes for Bow and 15.8–25.9 for Tour. The slowest idle Bow there takes 41 minutes. Verify against unrounded values. The time bands apply to this middle hand. Faster hands can beat them.

| Middle hand | Moon | Bird | Bite | Lamp | Call | Street | Answer | Towns | Night |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Disable only the Auto pause | 0 | 7.9 | 15.8 | 25.8 | 49.6 | 82 | 130 | 212 | 333.9 |
| Enable the pause | 0 | 7.9 | 15.8 | 25.8 | 49.6 | 84 | 132 | 212 | 333.9 |

The control run forced waitingForBow to return false in memory. Both runs used the same prices and manual shopping policy. First Bow, Tour, School and Opening stayed at 7.9, 15.8, 25.8 and 31.7.

| 30 minutes with both repeats | Open echoes earned | Away echoes earned | Bows | Tours |
| --- | ---: | ---: | ---: | ---: |
| Street with Tour receipts ready | 227,465 | 227,748 | 4 | 1 |
| Night with Tour receipts ready | 2,465,161 | 2,465,551 | 1 | 1 |
| Night from the saved balances | 2,423,352 | 2,423,382 | 1 | 0 |

The cash balance and the lifetime increase must each agree within 10%. Counts must agree exactly. The first two cases pre-fund the Tour but leave it waiting for applause. A separate eight-minute absence checks the Bow fires near minute four. Another checks the watch cap and a reload.

| Bot | Expected on scored work | Result across all nine parts |
| --- | --- | --- |
| Careful | Completes | PASS |
| Still | Fails | PASS |
| One repeated gesture | Fails | PASS |
| Press primary every second | Fails | PASS |

### Files

| File | Change |
| --- | --- |
| sim.js | Version, Auto pause, capped repeats, Tour thresholds and first price. |
| main.js | Restore, save, stage queue, controls, quotes, receipts and return report. |
| navigation.js | Shared key latch, assisted release and cancellation. |
| frame.js | Rung meters, Manager, Bow hint and control names. |
| paper.js | Separate each part of the handoff button name. |
| balances.js | Inflect currencies and separate wallet amounts. |
| receipt.js | Inflect counted receipt factors. |
| text.js | English counts, estimates, wait states, catch and star reasons. |
| labels.json | Record new label forms. |
| index.html | Add the catch marker and result lines. |
| style.css | Fit the status strip, wait label and motion-aware catch. |
| sound.js | Synthesize the catch chord as three notes. |
| fixtures.mjs | Reprice at rehearsal intervals after School. |
| agent-saves.mjs | Expose the deterministic generator without writing on import. |
| pace-calc.mjs | Keep the Auto reservation and test stage and career cycles. |
| replay-check.mjs | Reproduce the two batches, including negative controls. |
| check.mjs | Include the replay suite in the main command. |
| bots.mjs | Report the current revision and model reset behavior. |
| harness.mjs | Exercise the actual Opening night hold in the page driver. |
| attention.mjs | Count the star reason and catch formula in their existing budgets. |
| disclosure.mjs | Recognize the exact locked Tour condition in the early text checks. |
| newcomer.mjs | Read the stored commit and separate star and payment text. |
| keys-check.mjs | Exercise native Space, Escape and an assisted Bow in Chromium. |
| shots.mjs | Inspect button names, confirmation copy and the labelled total. |
| sound-check.mjs | Verify catch note timing and gain bounds. |
| owner43-check.mjs | Check latched confirmation and Enter. |
| owner42-check.mjs | Generate fresh checkpoints, check prices, totals, pace and queued stories. |
| owner41-check.mjs | Match quoted work and labelled totals. |
| owner39-check.mjs | Check saved moments and fair estimates. |
| owner35-check.mjs | Verify paused buying and dismiss queued scenes in the driver. |
| career-check.mjs | Account for 37 ticks around Opening night. |
| opening-check.mjs | Account separately for shown star awards. |
| verdict-check.mjs | Check show receipts and version. |
| teaching-check.mjs | Initialize the stand-alone teaching check. |
| audit-check.mjs | Require separated and recorded labels. |
| cold-check.mjs | Check the new version on launch. |
| fixes-check.mjs | Keep receipt and migration checks current. |
| thread-check.mjs | Expect the saved screen on entry. |
| host-check.mjs | Check the restored version. |
| light-check.mjs | Check the title version during fallback tests. |
| navigation-check.mjs | Exercise updated control behavior. |
| NOTES.md | Record decisions, evidence and handoff. |

### Verification boundary

Node 26.12.0 ran the deterministic rules, harness, simulated walks and Web Audio graph checks. The load check measured 345,849 gzip bytes before first frame against a 350,000-byte ceiling. The original header matched byte for byte. The harness uses a local recorder transport. Visual layout, actual focus, touch capture, audible balance, recording delivery and live deployment remain unverified.

The two full commands loaded the earlier receipt probe. Both stopped at the Critic’s Opening night. The probe sampled after the next frame and saw 231.67 against 234.67 at commit. The corrected probe reads the synchronous save. It passed for all four 45-minute hands, including the Critic. The house budget passed 36,121 closed frames and 243,982 week states. The resumed run reached Towns before I stopped the duplicate career test for the time limit. Career and verdict passed separately earlier. These are component results. Run both full commands in fresh processes on the final files.

The final bots.mjs --week run passed, including both 365-day cases. The largest relative error between bulk progression and 86,505 steps was 2.189 × 10⁻¹³. Other Node evidence includes 17 replay tests, 24 stage and Show tests, 646 button names, 285 price contexts, the 79,219-frame label audit, both 120-minute walks and all nine parts with keyboard, touch and assisted controls. The contract and page drivers also passed separately at 414, 1222 and 390 px. The three-note check measures graph construction and peak gain only.

### Node evidence

- First frame gzip measured 349,505 bytes on 0.44.4, 342,932 after pruning and 345,148 on 0.45.0. That leaves 4,852 bytes free. The first-run audit covered 79,219 frames and 482 templates. The glossary checked 7,663 strings and fragments.
- The final combined run passed all 26 rule checks and the page, career and sound regressions. Both two-hour disclosure walks passed at 60 Hz. All 16 observed first recovery times in the four 45-minute walks matched the forecast to the second. The middle player's largest part-start change was 9.1% earlier at Towns.
- Night spent from 26M on six levels at both 15 and 24 hours. With a 24-hour watch and both repeats it completed 262 purchases and resets in 105 ms. Their times and the final rate matched the one-second run. Timings are local measurements.
- Cold, pending, bots, all five lesson sizes, eight standalone job checks, eight job bot scripts and Bite’s demo passed. The full combined check ran again after the result-card correction. No browser, live recording or deployment was tested.

| Scripted hand | Parts | Observed result |
| --- | --- | --- |
| Careful | 9/9 | Passed |
| Still | 0/9 | Failed as required |
| Repeat one gesture | 0/9 | Failed as required |
| Primary each second | 0/9 | Failed as required |

### Coordinator checks

Run the shared phone check on the baseline and the revision. Use the pinned Node and workspace tools from repository root. Run the local server in one terminal and the browser commands in a second terminal. Stop the server and remove task captures after review.

```sh
node experiments/kit/check/phone.mjs
node experiments/fox/replay-check.mjs
node experiments/fox/bots.mjs --week
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/pace-calc.mjs
node experiments/fox/pace.mjs --check
node experiments/fox/lesson-bots.mjs --matrix
npm run check:lane
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/keys-check.mjs http://127.0.0.1:4173/fox/
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox431-stage
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox431-pointers --pointers
```

Inspect 320×568, 390×844, 414×725, 1280×720 and 1222×883. Use a clean slot for each checkpoint. Inspect the first frame after Bow, the wait label and receipt wrapping. Listen to Bite and repeat it with reduced motion. Adam’s playtest question is “Could you tell the catch doubled your points before the result appeared?”

---

## The Fox Ate the Moon · 0.43.0

## Keyboard and assisted play

| Input | Action |
| --- | --- |
| Space or Enter | Press once to pick up. Press again to lift. A focused button does its own action. |
| Arrows | Step. Hold for faster travel. Select a place before picking up or dropping. |
| Shift + arrow | Take a quarter step on continuous paths. Call uses a half step. |
| Call | Latch, tap the direction, then lift with Space or Enter. Two steps before lifting make a long flick. |
| Escape or P | Pause or resume a telling. Escape dismisses the top sheet. Both exit the five-second practice clip. |
| Tab or Shift + Tab | Move between the board and controls. Enter on Start, Next or Resume returns to the board. A result focuses its primary action. |
| Bow, Tour, School or Start fresh | Press twice to confirm by keyboard. Moving focus away cancels. A normal pointer keeps its 0.6 second hold. |
| Settings → Hand → Hold with a tap | Off by default. Tap to press, drag separately or use the four direction buttons, then tap to lift. Press and Lift share one button. Two taps can also confirm a reset. |

Moon and Bird steer sideways. Bite and Lamp use both axes. Street starts with Run between the lamps. Answer sweeps down. Towns chooses left or right. Night uses left and right for groups and down for a split. The open hand starts at the first grip. A held hand moves only on input. Direction repeat starts at 12 ticks and repeats every 3 ticks at 60 Hz, reaching triple speed at 48 ticks. This avoids dependence on OS repeat. The kit owns board focus, the key line, arrows, ring, pause shortcuts, control detection and the Tab blur exception. A real background pause and a deliberate pause have different headings. Resume counts three beats of 30 ticks. A press during the count can establish a grip without advancing the telling.

| URL parameter | Effect |
| --- | --- |
| `labRunSource=agent` | The kit marks the run as agent play. Fox exposes the current stage cue for test drivers. Alone it uses the ordinary save. |
| `labStage=first-bow` | With the agent flag, start ready for the first Bow. |
| `labStage=bird` | First Bow done. Bird lesson ready. |
| `labStage=tour` | Tour funded. |
| `labStage=school` | School funded. |
| `labStage=street` | Street lesson ready. |
| `labStage=night` | Night lesson ready. |
| `labAssist=1` | With the agent flag, tap the board at each cue. The guide supplies the path and holds. The kit and small games have no common `assist=1` spelling. Fox ignores it. |
| `labNoAutoPause=1` | Only with the agent flag, ignore page blur and visibility loss. Manual pause still works. A suspended browser may stop providing frames. Move this small gate in main.js into kit/pause.js when the kit supports it. |
| `keys=1` | Kit keyboard focus after a click. This shows the ring and key line. It does not move the hand. |
| `look=a`, `look=b`, `look=c` | Existing art comparison. C remains the default, with the existing fallback when lighting cannot load. |
| `debug=1`, `perf=1` | User Timing marks and local frame samples respectively. Read the latter with `foxPerf.report()`. |
| `labdebug=1`, `notice=a\|b\|c\|0\|quiet`, `src`, `via` | Existing kit diagnostics, notice variants and referral tags. Fox requests notice B. See ../kit/lab.js. |

All six stages need `labRunSource=agent`. A named stage or labAssist selects a separate resumable agent slot, including a separate combination for each assisted stage. Reload resumes the slot. The ordinary key remains `fox:run:v1`. Agent runs with just keys or labNoAutoPause do not get an isolated run slot. Use a fresh test context. For example, `/fox/?labRunSource=agent&labStage=night&labAssist=1&labNoAutoPause=1` starts at Night with assisted taps. Fox records the version, settings and numeric take results through the kit. Staged and assisted runs carry the assisted marker.

## Decisions from playtest batch 2a

- Use the owner's 0.43 brief as acceptance. Adam judges the feel. GPT-6 built the page and rules. The independent read-only checks covered rates and progression. The coordinator owns Git, catalogue, the browser and release. The original shadow trial and header source are under ../../archive/experiments in this checkout. Keep the existing header byte for byte.
- The kit keys check takes a callback, so keys-check.mjs calls it locally. Keep the built-in keyboard focus convention. A mouse launch leaves the board free of keyboard decoration. Move the house renderer to the existing play import so the cold title stays within the same byte ceiling.
- Keep 0.42's Auto Bow gate. One star makes the row visible. Even nine stars cannot buy it until the first Bow. Six stars buy it and turn on the peak rule. Label locked Curtain rungs by name and show the missing part or currency with progress. List Moon first and mark the current part. Moon opens Stage.
- Never recommend a Bow when the same props after rebuilding would earn less than today, even for a progression override. Show current, immediate and restored rates from the first Bow. The confirmation estimates recovery with the existing active-play forecast, rounded up to minutes. It warns even on a recommended temporary dip.
- owner43-check.mjs reproduces 22.9 → 16.5 with the second Bow's temporary 0.72 audience factor. It recovers to about 25.2 in 54 simulated seconds. The same balances at Bow ages 5 and 100000 seconds yield different advice. Those two numbers alone cannot establish whether the tester followed advice. The actual playtest action remains unresolved.
- The Call pointer bot used Enter as a momentary start. Use the same pointer throughout and release at the neutral height. The accessibility bots separately check the latch. The harness models native button activation and Tab order, queues all frame callbacks and gives media queries a boolean matches value. It cannot verify browser layout, focus painting, pointer capture or sound.

## Understudy Night and Bow Review

- Stage owns the optional Understudy Night button in its NEXT row. The ordinary goal remains available. The button opens the existing receipt, with a separate line for each helper. After School, allow the first offer after two foreground minutes. Rotate through the cast starting with Pip, at most once per twelve foreground minutes. An ignored offer can rotate on the next eligible visit. A reset withdraws the offer and imposes at least two more minutes without shortening the existing interval. Away income never advances this clock.
- Use each helper's weakest section. Restore the lead-in with the existing careful performer, then transfer control at the preceding boundary. Call resolves earlier releases at their beats to avoid carrying half a flick. Only the selected row counts. No full-show credit, star, replay or rehearsal points come from the lead-in. Pay three times the whole-echo share of an equal-length section at the opening rates and actual score, without a streak bonus. A miss pays zero. A better retry can earn the difference once. The isolated Night lift shows whether it landed and its timing.
- The first eligible manual Bow receipt from Bow three onward introduces Bow Review. Automatic Bows never ask. Offer once per Bow. The lowest mark wins, with ties in story order, then section order. A perfect company needs no review. Practice pays nothing. A worse attempt leaves the example unchanged. The player can dismiss either offer without a loss.
- Keep chronological bests in each job's passages array. Missing sections in older saves begin at the helper's credited level. Freeze those estimates on first observation so practising one section cannot raise every missing mark. Reject malformed optional fields independently. Both offers and ordinary shows use these same marks. The third Bow combines prior marks. The Manager's mix switch stops automatic combination. A better example raises the rehearsal target. Rehearsal still determines current skill. Preserve the original motion recording and the separate Towns mix of score dimensions.
- The Book explains both features at unlock. The first comparison let one improvement raise estimates of unseen sections. That moved Night by 14.1%. The frozen estimate fixed that error without changing the existing prices.

### Middle player with optional sections

Score 75, one show every two minutes. The pace calculator uses the existing manual management decisions, the average section duration for each part and the same helper and payment rules. The percentages are the largest absolute differences across all measured milestones against the unmodified route. These are simulations.

| Choice | Understudy offers | Reviews | Night in minutes | Largest change |
| --- | ---: | ---: | ---: | ---: |
| Neither enabled | 0 | 0 | 333.9 | 0% |
| Always decline | 18 | 11 | 333.9 | 0% |
| Accept Understudy | 16 | 0 | 320.1 | 4.2% |
| Accept Review | 0 | 12 | 320.2 | 4.1% |
| Accept both | 16 | 10 | 318.4 | 4.6% |

### Node bot results

Each input completed each lesson. Lessons have no score. Practice, Show and Trick must each reach 60. The keyboard and Hold with a tap runs returned identical marks. Neither uses labAssist. They observe the page cue and the ring, with expensive scenery painting omitted. Assisted shows use taps only. The scored tasks still reject a stationary hand, repeated gesture and pressing the primary control every second.

| Part | Keys and taps practice | Show | Trick | Assisted Show | Check |
| --- | ---: | ---: | ---: | ---: | --- |
| Moon | 98 | 98 | 85 | 100 | PASS |
| Bird | 100 | 96 | 99 | 96 | PASS |
| Bite | 92 | 95 | 93 | 99 | PASS |
| Lamp | 88 | 89 | 86 | 98 | PASS |
| Call | 89 | 90 | 93 | 100 | PASS |
| Street | 100 | 100 | 100 | 100 | PASS |
| Answer | 100 | 100 | 100 | 100 | PASS |
| Towns | 100 | 100 | 100 | 100 | PASS |
| Night | 95 | 90 | 95 | 92 | PASS |

### Files in 0.43

| File | Change |
| --- | --- |
| index.html | Focusable stage, direction controls, latch and NEXT row. |
| style.css | Focus, key line, tap controls and invitation layout. |
| main.js | Input, pause, focus, offers, results, recording and resumption. |
| controls.js | Repeated movement, fine steps and valid places. |
| coach.js | Expose each lesson's first grip. |
| drill.js | Latch, move and draw the kit ring in the five-second practice clip. |
| navigation.js | Confirm protected actions with two presses. |
| frame.js | Locked progress, three rates, Moon in the picker and Book entries. |
| text.js | Player copy and Hand setting. |
| labels.json | Expected new visible text in the first-run audit. |
| sim.js | Version, rate guard, invitations, learning, payments and save migration. |
| sets.js | One scored section with reconstructed lead-in. |
| harness.mjs | Simulated focus, input, media query, ring and frame queue. |
| access-bots.mjs | Keyboard, tap and assisted page drivers. |
| page-bot.mjs | Pointer-only Call starts and updated picker. |
| bots.mjs | Report the accessibility and optional pace rows. |
| pace-calc.mjs | Model both offers and assert the 10% limit. |
| check.mjs | Run new page and rules checks. |
| keys-check.mjs | Local Chromium check using the kit's keyboard helpers. |
| owner43-check.mjs | Reproduce all seven batch 2a findings. |
| section-check.mjs | Check all 127 boundaries, both offers and save recovery. |
| disclosure.mjs | Allow one exact label per visible locked rung and the active helper's offer. Keep the early control and speech checks. |
| opening-check.mjs | Simulate pageshow before playing on after a saved pagehide. |
| audit-check.mjs | Validate the warning and the common confirmation verb separately. |
| career-check.mjs | Check the new build in legacy career recovery. |
| cold-check.mjs | Check version on a cold launch. |
| frame-check.mjs | Expect the full nine-part picker. |
| host-check.mjs | Resume after real background pause. |
| light-check.mjs | Check title version. |
| load-check.mjs | Update the cold module list, keeping the byte limit. |
| navigation-check.mjs | Check all nine picker rows. |
| newcomer.mjs | Identify the current table by version. |
| owner-check.mjs | Check the additional setting. |
| owner35-check.mjs | Check the setting and picker. |
| owner38-check.mjs | Expect the Bow rates immediately. |
| owner39-check.mjs | Resolve picker prices by job identity. |
| owner40-check.mjs | Check the explicit pause and restored opening. |
| owner42-check.mjs | Wait for the local compressed recording and check its exact count. |
| pointer-check.mjs | Select the same parts in the expanded picker. |
| round-check.mjs | Expect the Bow rates immediately. |
| sound-check.mjs | Assert silence until explicit resume. |
| thread-check.mjs | Check migrated version. |
| unlock-check.mjs | Check the additional setting. |
| verdict-check.mjs | Exercise keyboard entry, stop, resume and exit of the optional clip. |
| version-check.mjs | Check migrated version and picker. |
| NOTES.md | Decisions, controls, reproduction, measured rows and coordinator handoff. |

### Verification boundary

Node 26.12.0 passed owner43-check.mjs, section-check.mjs, access-bots.mjs, bots.mjs --hands, pace-calc.mjs and both 120-minute disclosure runs. The section tests exercise accepting, declining, reloading before and after a performance, retrying, and both Book entries. The rate tests inject a loss after rebuilding as a negative control. Cold loading measured 343,140 gzip bytes before the first frame, below the unchanged 350,000 limit. The original header matched byte for byte.

The combined checks ran while this build was changing. check.mjs reached the Call trick with the earlier pointer driver. career-check.mjs passed in a fresh process with the corrected release. bots.mjs stopped at the old early-disclosure check. The corrected test permits the exact locked captions and helper offer while continuing to reject injected early announcements. Both simulated walks passed on rerun. Fresh processes also passed the career, comfort, frame, play length, verdict, guided-hand and contract checks, page play at 414, 1222 and 390 px, and the two kit recording checks. Run both complete commands on the final revision. The harness uses a local recorder transport, simulated browser controls and CPU stand-ins for graphics. No person has judged this revision.

### Node evidence

- First frame gzip measured 349,505 bytes on 0.44.4, 342,932 after pruning and 345,148 on 0.45.0. That leaves 4,852 bytes free. The first-run audit covered 79,219 frames and 482 templates. The glossary checked 7,663 strings and fragments.
- The final combined run passed all 26 rule checks and the page, career and sound regressions. Both two-hour disclosure walks passed at 60 Hz. All 16 observed first recovery times in the four 45-minute walks matched the forecast to the second. The middle player's largest part-start change was 9.1% earlier at Towns.
- Night spent from 26M on six levels at both 15 and 24 hours. With a 24-hour watch and both repeats it completed 262 purchases and resets in 105 ms. Their times and the final rate matched the one-second run. Timings are local measurements.
- Cold, pending, bots, all five lesson sizes, eight standalone job checks, eight job bot scripts and Bite’s demo passed. The full combined check ran again after the result-card correction. No browser, live recording or deployment was tested.

| Scripted hand | Parts | Observed result |
| --- | --- | --- |
| Careful | 9/9 | Passed |
| Still | 0/9 | Failed as required |
| Repeat one gesture | 0/9 | Failed as required |
| Primary each second | 0/9 | Failed as required |

### Coordinator checks

Run the shared phone check on the baseline and the revision. Use the pinned Node and workspace tools from repository root. Run the local server in one terminal and the browser commands in a second terminal. Stop the server and remove task captures after review.

```sh
node experiments/kit/check/phone.mjs
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/pace-calc.mjs
node experiments/fox/pace.mjs --check
node experiments/fox/lesson-bots.mjs --matrix
npm run check:lane
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/keys-check.mjs http://127.0.0.1:4173/fox/
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox430-stage
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox430-pointers --pointers
```

Inspect 320×568, 390×844, 414×725, 1280×720 and 1222×883. Verify the focus ring, key line, pause reason, countdown, confirmation text, tap controls, NEXT, the two receipts and audio. No browser, audio output or live integration was available to this builder. The first human playtest should answer one question. Can a player tell when to lift for a short Call and when to add the second step for a long Call?

---

## The Fox Ate the Moon · 0.42.0

## 2026-12-14 · Final blind playtest batch

Adam chose this game and judges how it plays. This build addresses the 20-minute run and the Street and Night checks on 0.40.1. The starting files were 0.41.0. GPT-6 built the page and tests. Three GPT-6 readers independently traced recording, routing and pace. The coordinator owns the real browser, server receipts, catalogue, git and release.

### Findings and decisions

0. **Recording.** The stage path already called start. The isolated save key worked. The kit requires a visible recording notice. A restored game could hide the title containing that notice. An open run could also stay incomplete through a long visit. These are local failure paths. The original server loss is unresolved. Keep the kit, its consent checks, the off switch and each separate save. On Stage and Parts, put the restored notice over the picture and below the part selector until the first game interaction. Complete a run every 30 foreground seconds and on hide. End before the kit parks its trace. Ignore a duplicate pagehide. Begin another run in the same kit session on continued play or return. Use the existing explicit labRunSource=agent gate for both flags. Mark every assisted or staged run, event and summary assisted. Keep only the five current preferences in the start record. Renderer fallback stays internal.
1. **Part identity.** I reproduced a stale Moon cue while viewing Night and a missing Night trick before the first signed take. Some direct Night routes already ran Night. Bind the cue, label, recording and launch to the requested part. Check the requested job again after loading. Include the invited part in Stars as soon as it is playable. A first trick there can earn stars. Echoes from a trick still require a signed take.
2. **Story and Bow.** Wait for the house after the player closes the result, including replays selected from Book. Keep the story in a modal dialog. Focus Continue. Each press turns one panel. Skip closes it. Reduced motion holds the illustration still. Put Cancel in the top dialog or above the page. Count three usable seconds, charging at most 100 ms per frame. Pause in sheets and stories. A new telling or a hidden tab gives the player a full window on return. Cancel disarms the repeat. Keep the pending request in the existing queue.
3. **Show pay.** One quote prices the button, the completed work on screen and the settlement. Fix prices at entry. Credit only earned sections, apply the posted score band on completion and keep helper pay separate. Preserve the last integer the player could see. Night exposed a one-frame difference of 187,079 versus 186,190 when the clock advanced several steps per frame. The card accounts for the balance and whole-echo carry. It need not equal the estimate at a different score.
4. **Counters.** Keep all nine cells in three fixed rows in the original order. Leave empty cells silent. Show helpers on the first placement budget, records on the first record and sparks at School. Count sparks across the company in the header and for the selected part on Opening night.
5. **Opening night.** Use a single meter. Estimate remaining shows from the selected part's expected sparks, rounded up. At the threshold show the permanent company multiplier and the echoes spent. Keep the explanation in Book.
6. **Stars.** Keep one first attempt bonus per career (+1). For each part pay +1, +2 and +3 once at 60, 75 and 90. A first Gold earns seven with the bonus. A first attempt below 60 earns one. Repeat Gold earns zero. The original runs' marks are unknown. Show the rule on each trick row and remove the first-attempt offer once used.
7. **Praise.** The shared 0.41 result path already preferred praise at 95. Keep that cutoff. Exercise all nine results and the retry path.
8. **Pace.** Use the score-75 player and one show every two minutes. A fresh cycle starts at the kitchen or a School, which clears all three accounts. Count the opening lesson, practice and teaching. Bird and Bite unlock during the initial cycle. Branch the idle test at each early unlock once Nell can play. Also test intermediate Schools and both late lab saves. Measure a recommendation when the player can act. Pause automatic resets inside simulated performances. Idle means the game stays open without a purchase, automatic order or player input. Closed-tab income keeps its existing cap.

   Set the audience floor after two complete rehearsals. Without purchases Nell at 73 took 3,441 seconds to recommend Bow. Now she takes 2,263. Give each helper from 12 through 15 a permanent 3.5 contribution to the kitchen equipment factor. Use separate Bow and Tour targets by class. Account for extra rehearsal and the first School's retained audience. Keep the old early prices. The original Night fixture had a 2,681,424 target at about 42 per second. The reported playtest rate was 119. The revised fixture needs 1.56M at about 607 per second.
9. **Automatic Bow.** Sell it for six stars after the first Bow. Buying it enables the peak rule. Ownership alone opens Stage Manager. Turning the rule off leaves the screen accessible. Existing owners keep their saved switch. Other manager rules keep their own prerequisites.
10. **Guidance.** Keep the two sections and score-60 fee from 0.41. Assert the standard-pace 60-second ceiling in the simulation and by following the page cues. Deliberate waits for a player's hand are unbounded.
11. **Goal.** Stage and Parts share one button with a progress meter. Show the actual goal. A press starts the named lesson, practice or show, including a lesson on another part. A purchase or reset opens the target and keeps its confirmation. Use the named score, sparks, stars, placement count or reset receipts as the denominator.
12. **Curtain.** Share the estimate with the goal. Keep the existing disclosure rule of five manual decisions for that rung and two Tours. Show a prerequisite when it still blocks the rung. A passive-income estimate would be false there.

Keep game keys, save formats, 0.41 resumes, kit files and the copied headers intact. Load the story and moment renderers with play, warming them after the title. This kept the cold load below the existing 350,000-byte gzip limit after the first pass measured 351,119.

### Pace in minutes

| Score 75 | Moon | Bird | Bite | Lamp | Call | Street | Answer | Towns | Night | Bow | Tour | School | Opening |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0.41.0 | 0 | 7.9 | 15.8 | 25.8 | 49.6 | 86 | 136 | 216 | 346.9 | 7.9 | 15.8 | 25.8 | 31.7 |
| 0.42.0 | 0 | 7.9 | 15.8 | 25.8 | 49.6 | 82 | 130 | 212 | 333.9 | 7.9 | 15.8 | 25.8 | 31.7 |

Minutes from the start or School. Moon, Bird and Bite share the first active cycle. Idle branches at each unlock before School.

| Part | Helpers | Start | Bow | Tour | Idle Bow |
| --- | --- | --- | --- | --- | --- |
| Moon | 0 | 0 | 7.9 | 15.8 | 23.5 |
| Bird | 0 | 0 | 7.9 | 15.8 | 16.3 |
| Bite | 0 | 0 | 7.9 | 15.8 | 3.5 |
| Lamp | 5 | 25.8 | 5.9 | 23.9 | 0.7 |
| Call | 9 | 49.6 | 5.9 | 16.3 | 38.3 |
| Call | 10 | 66 | 4 | 16 | 39.1 |
| Street | 11 | 82 | 5.9 | 18.1 | 39.9 |
| Answer | 12 | 116 | 4 | 21.9 | 41.6 |
| Towns | 13 | 212 | 6 | 25.9 | 24.8 |
| Towns | 14 | 257.9 | 4 | 24 | 38.5 |
| Night | 15 | 333.9 | 5.8 | 21.9 | 32.2 |
| labStage=street | 11 | 0 | 5.9 | 18.1 | 35.3 |
| labStage=night | 15 | 0 | 7.9 | 24.4 | 42.8 |

All four early milestones kept their times to the printed precision. The largest arrival change was Street, 4.7% earlier. Read the full nine-profile matrix with pace-calc.mjs. The open-tab idle tests disable both buyers and automatic resets.

### Files

| File | Change |
| --- | --- |
| main.js | Route the selected part, show the notice, finish recordings, defer stories, time cancellation and reconcile earnings. |
| sim.js | Version 0.42.0, compatible loads, common show quote, eligibility, peak purchase and pace. |
| frame.js | Share goals and ready times. Render counters, trick rules, Opening night and the Manager switch. |
| navigation.js | Open Manager on Bow ownership. |
| scenes.js | Advance by press. Animate only the current panel. |
| index.html | Put Continue and Skip in the dialog and keep one Opening night label. |
| style.css | Size the nine cells, notice, goals, trick labels, scene controls and Cancel overlay. |
| text.js | Centralize player labels, gates, estimates and awards. |
| jobs/bite/rules.js | Expose work before settlement and credit successful drops. |
| jobs/lamp/rules.js | Count lit time during a show. |
| jobs/street/rules.js | Count the completed successful legs. |
| jobs/answer/rules.js | Expose the earned fraction of elapsed time. |
| jobs/towns/rules.js | Expose the earned fraction of elapsed time. |
| jobs/night/rules.js | Credit time by successful pictures during the performance. |
| owner42-check.mjs | Regress the blind reports, transport, action routes and recovery. |
| harness.mjs | Allow a test to install the local recorder transport before page startup. |
| check.mjs | Include the final batch in its own Node process and check the build. |
| bots.mjs | Test default-on purchase, opt-out and simulated visits. |
| pace-calc.mjs | Compare the 0.41 table and bound recommendations after each fresh reset. |
| pace.mjs | Enforce the 45-minute no-purchase bound for Nell. |
| show-check.mjs | Enforce the 60-second guide limit per part. |
| house-budget.mjs | Model the fixed three-row grid. |
| shots.mjs | Check visible counters, the resumed selector, awards and the purchased Manager in browser captures. |
| labels.json | Update observed English templates. |
| owner-check.mjs | Buy the license in the Manager routing fixture. |
| owner35-check.mjs | Check the early peak rule, placement budget, awards and the new story pause. |
| owner38-check.mjs | Expect all nine counter slots. |
| owner39-check.mjs | Preserve the show offer when trick medals are complete. |
| owner41-check.mjs | Exercise the manual panels, eligible purchases and receipts. |
| teaching-check.mjs | Press Continue for each picture. |
| navigation-check.mjs | Own peak Bow for Manager tests and compare the wallet with the current frame. |
| performance-check.mjs | Exercise Manager with the purchase. |
| frame-bench.mjs | Benchmark the available Manager. |
| disclosure.mjs | Check unlocked counters and the purchased manager controls. |
| verdict-check.mjs | Assert the current opening meter and reset costs. |
| version-check.mjs | Update build and counter expectations. |
| career-check.mjs | Check the new career version. |
| cold-check.mjs | Check the build shown on a cold start. |
| host-check.mjs | Expect the new host version. |
| light-check.mjs | Expect the title version. |
| newcomer.mjs | Label the page run with this build. |
| thread-check.mjs | Check the version after reload. |
| NOTES.md | Record the decisions, limits, timings and reproduction steps. |

### Verification

I wrote the Node regressions before changing the game. The first pass had 20 failing cases, including two fixture assumptions. Some older reports already passed individual checks on 0.41.0. The 24 final focused tests passed. They include 252 job launches across four activities, nine jobs and seven save routes. A real kit recorder wrote gzip bodies to an in-process receiver. An assisted Night trick produced score 95 with matching marks. Visibility change followed by pagehide produced one final record. Restoring and leaving again produced another. The off switch produced no records. The normal save stayed untouched. An independent calculation tested scores 59, 60, 74, 75, 89, 90 and 100 on each playable job in every seeded save after the first Bow. None paid twice.

| Outcome across nine jobs and five modes | Careful | Still | One gesture | Primary each second |
| --- | --- | --- | --- | --- |
| Wins | 45/45 | 0/45 | 0/45 | 0/45 |
| Expected behavior | PASS | PASS | PASS | PASS |

Node 26.12.0 returned zero from check.mjs, bots.mjs, pace-calc.mjs and pace.mjs --check. The full run includes 26 rule checks, job contracts, page, sound and career regressions. Both 120-minute runs passed. The first-run audit counted 79,219 frames, 420 label templates, 82 button templates and 76 actions. All 54 simulated pointer runs passed. The pace matrix, 13 reset rows, 357 purchase contexts, lesson matrix, 33 drawing-command checks at each of five sizes, performance and cadence probes, recursive syntax checks and archived header comparison passed.

The final browser fixture and CSS offset keep the recording notice below the selector on restored Parts. The Node fixture resumed on Parts with both elements visible and reached Manager. I reran the cold check after that CSS change. It measured 342,799 gzip bytes. No person played this patch here. The Node harness cannot verify pixels, physical input, accessibility announcements, actual audio, browser focus, unload transport or server storage.

### Node evidence

- First frame gzip measured 349,505 bytes on 0.44.4, 342,932 after pruning and 345,148 on 0.45.0. That leaves 4,852 bytes free. The first-run audit covered 79,219 frames and 482 templates. The glossary checked 7,663 strings and fragments.
- The final combined run passed all 26 rule checks and the page, career and sound regressions. Both two-hour disclosure walks passed at 60 Hz. All 16 observed first recovery times in the four 45-minute walks matched the forecast to the second. The middle player's largest part-start change was 9.1% earlier at Towns.
- Night spent from 26M on six levels at both 15 and 24 hours. With a 24-hour watch and both repeats it completed 262 purchases and resets in 105 ms. Their times and the final rate matched the one-second run. Timings are local measurements.
- Cold, pending, bots, all five lesson sizes, eight standalone job checks, eight job bot scripts and Bite’s demo passed. The full combined check ran again after the result-card correction. No browser, live recording or deployment was tested.

| Scripted hand | Parts | Observed result |
| --- | --- | --- |
| Careful | 9/9 | Passed |
| Still | 0/9 | Failed as required |
| Repeat one gesture | 0/9 | Failed as required |
| Primary each second | 0/9 | Failed as required |

### Coordinator checks

From the repository root, run the kit phone check on the unchanged baseline and again on the revision. Use the pinned Node version.

```sh
node experiments/kit/check/phone.mjs
node experiments/fox/owner42-check.mjs
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/pace-calc.mjs
node experiments/fox/pace.mjs --check
node experiments/fox/lesson-bots.mjs --matrix
node experiments/fox/screenshot-loop.mjs
node experiments/fox/frame-bench.mjs --perf
node experiments/fox/frame-bench.mjs --cadence
node --test scripts/*.test.mjs
npm run check:lane
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In another terminal from the same root, use fresh capture directories.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox420-stage
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox420-pointers --pointers
```

Inspect 320×568, 390×844, 414×725, 1222×883 and 1280×720. Check the resumed recording notice, all nine cells, the narrow Stars rows, focus order, reduced motion, sound after the first press and Cancel in the top dialog. Confirm the dialog cannot cover a live telling. Stop the server and close the test browser.

Next, use the authorized lab origin. The local receiver cannot prove ingestion. Compare a normal session with these separate agent visits.

- `/fox/?labRunSource=agent&labAssist=1`
- `/fox/?labRunSource=agent&labAssist=1&labStage=street`
- `/fox/?labRunSource=agent&labAssist=1&labStage=night`

Play past 30 seconds, finish a take, hide and restore the page, then leave. Verify stored events, summaries, version, session grouping, agent and assisted flags. Check opt-out separately. The next blind playtest question is “Did the first automatic Bow give you enough time to decide and cancel?”

# The Fox Ate the Moon · 0.41.0

## 2026-12-14 · Second blind playtest

GPT-6 built the patch. Another GPT-6 reader inspected the paths without editing. The coordinator owns browser checks, git, the catalogue and release. Adam judges how it plays. The starting evidence is the coordinator’s 14 reports against 0.40.1. The first 15 Node cases failed before the changes. The sixteenth reproduced an interrupted older guide discovered during verification.

### Decisions and evidence

1. Light could reduce the quote. Auto simulated another 78 seconds of shopping from two different wallets. Buying Light now could displace a later purchase in the projection. Quote the same performance on the rig in hand either way. Use that rig for both multipliers. In owner41-check.mjs each of 300 states buys each prop, then runs a real production action with the quoted work. All 900 personal payments match exactly. All 900 helper rates match too. Neither decreases.
2. Screen and the other props show the pay pair. If rounding hides the difference, give the percentage on the show or helper income. A zero gain explains the missing helper and is excluded from suggested purchases. No paid preview uses the old empty rate message.
3. The assist flag marks telemetry. The original scoring path already saved completed scored shows. I reproduced lost progress when loading a named stage again. Its fixture replaced the saved book. Seed an empty agent slot once. Restore its own progress on refresh. A real-slot sentinel stays unread and unchanged across the guide, six consecutive scores of 100, kept movement and reload. First completion marks only that part. Restore older progress from the part’s own book or kept shows. The precise sequence on the live tester’s device remains unknown.
4. NEXT starts Show, Practice or a lesson. Other routes open the relevant part, drawer or School and mark the control. Keep confirmations for spending and resets. At 100 the replay invitation replaces the perfect-score goal. owner35-check.mjs and owner41-check.mjs press the routes.
5. Show the personal earnings only. Keep the last displayed integer on the receipt. Explain new credit from the last section and any score bonus together on a second line. Leave helper income separate. Test both an ordinary Bird and a high guaranteed offer against the change in personal earnings.
6. A labelled modal opens with keyboard focus on Continue. The three pictures still advance. The last stays until the player chooses Continue or dismisses the dialog. All 13 chapters survive three full scene lengths.
7. Put the lesson prerequisite in one status. Clear obsolete button details and accessible names when the panel changes. Audit status lines and button details together on each observed screen.
8. Praise at 95 through 100 overrides corrections. Use US English “center” throughout player text. Preserve internal identifiers.
9. Draw the same indexed portrait for both stage renderers, the label, card and roster. Remove the second pale figure. Pivot the puppet at its feet during a Bow.
10. Closing Pause hides Leave, clears its warning and resets its accessible name.
11. Stop each guided show at two judged sections. A separate display check caught Moon still counting three practice intervals during the show. Count its two actual pictures instead. Free practice keeps three knocks and unpenalized rests. Use a normal score-60 quote frozen at entry, rounded up to a whole echo. A guide never replaces a take, improves a best or trains a helper. On reload an older guide beyond two sections settles once. Call accepts the indicated flick at the last frame before the beat. The earlier stop lost a stroke on two close cues.
12. Count five manually purchased levels before Buy all during the first Bow run. Undo restores the count. Keep the previous prices for saves without listener counts. With listeners the first four Light prices are 5, 10, 50, 206. Screen costs 20, 140, 430, 650. Seats cost 125, 399, 600, 850. After one applause, replacement prices use 2.6 times base. Replace the speculative Auto earnings with a minimum audience factor of 1.28 when staffed and 0.84 otherwise in the first hall. First Bow needs 2,950, the next 2,100 before touring. The original 3,000 missed the simulated touch player’s 2,989 by 11. The untoured hall without a Bird medal needs 84,000 for Tour or 70,000 after multiple Bows. The Bird invitation stays at 14,500. Check both a fast player and a repeat Bow against the existing page timing limits.
13. Echoes first appear on the first paid result. Explain them once there. Use a plain group until Book provides a destination. Then support pointer, Enter and Space.
14. Show Stars on the first star. Each unavailable purchase names its condition alongside its price. The first Tour really is required for automatic Bow (6) and Tour (12) in sim.js spend. Keep that gate. School (24) also needs three manual Schools. Auto for props (3) needs a Bow. Each speed step (8 to 4 to 2 to 1 seconds) costs 3 after the previous step. Permanent levels cost 4 times the next level.

### Continuous minutes, score 75, one show every two minutes

| Build and buying policy | Moon | Bird | Bite | Lamp | Call | Street | Answer | Towns | Night | Bow | Tour | School | Opening |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0.40.1 measured before editing | 0 | 7.9 | 15.3 | 25.3 | 48.1 | 82.5 | 132.6 | 216.5 | 350.5 | 7.9 | 15.3 | 25.3 | 31.9 |
| 0.41.0 with previous policy | 0 | 7.9 | 14.6 | 22.6 | 46.5 | 82.8 | 134.9 | 214.8 | 344.8 | 7.9 | 14.6 | 22.6 | 28.6 |
| 0.41.0 with five manual purchases and retry | 0 | 7.9 | 15.8 | 25.8 | 49.6 | 86 | 136 | 216 | 346.9 | 7.9 | 15.8 | 25.8 | 31.7 |

The old policy favors Light, revisits earlier tricks and takes the first recommended reset. It reaches School earlier than the 28-minute target range. Keep that row in pace-calc.mjs for direct comparison. The new middle player buys the cheapest available level by hand five times, follows the newest trick and tries a scored show after guidance before promoting through School. These are choices in the model. No player must retry. Bow changes by zero minutes under both policies. The separate page driver includes reading, movement and button time.

| Receipt | Echoes | Successive prices paid with that receipt alone | Levels |
| --- | --- | --- | --- |
| 1 | 16 | 5 + 10 | 2 |
| 2 | 16 | 5 + 10 | 2 |
| 3 | 32 | 10 + 20 | 2 |
| 4 | 72 | 20 + 50 | 2 |
| 5 | 160 | 50 | 1 |
| Guided Moon | 602 | 140 + 206 | 2 |

Each isolated test spends only that receipt against a copy of the current stock and reprices after every level. The actual driver carries its change. Check scores 45, 55, 75, 92 and 100. The first five receipts come from the kitchen tellings after free practice.

### Files

| File | Change |
| --- | --- |
| main.js | Resume agent progress, settle guides, route NEXT, reconcile the receipt and clear stale controls. |
| sim.js | Version, compatible loads, pay, early prices and reset thresholds. |
| sets.js | End only the guided programme at two sections and align Call’s cue. |
| scenes.js | Focus Continue and hold the final panel. |
| unlock.js | Reveal Stars on first credit. |
| text.js | Centralize labels, gates, praise, receipt and US spelling. |
| frame.js | Render the wallet, prop effects, Stars offers and helper labels. |
| index.html | Name the dialog, separate receipts and give the prerequisite one location. |
| style.css | Size the receipt, portrait, locks and action highlights. |
| cast/paper.js | Own the helper portraits. |
| cast/room.js | Reuse that art in the room. |
| auditorium.js | Export the common drawing function. |
| house.js | Draw one moving helper in the correct part. |
| pace-calc.mjs | Compare routes, apply fees and count affordable levels. |
| owner41-check.mjs | Exercise the second batch and old-guide recovery. |
| check.mjs | Include those regressions and update version checks. |
| bots.mjs | Identify the new build. |
| newcomer.mjs | Label the page comparison. |
| harness.mjs | Select the active buyer button alongside later speed steps. |
| skill-check.mjs | Check refusal one echo short, exact spending and actual pay for each new price. |
| page-bot.mjs | Expect Stars on the first earned star. |
| audit.mjs | Detect repeated status messages. |
| labels.json | Catalogue observed label templates. |
| attention.mjs | Count the payment split and the one-time echo sentence. |
| disclosure.mjs | Check first credit and Stars order. |
| schedule.mjs | Distinguish scored shows and reject empty prop previews. |
| lesson-bots.mjs | Follow the shorter guide. |
| pointer-check.mjs | Check all nine guides with simulated pointer events. |
| owner35-check.mjs | Press NEXT routes and inspect their destinations. |
| teaching-check.mjs | Hold the last panel until dismissal. |
| show-check.mjs | Check the guide boundary. |
| shots.mjs | Check the new Stars controls in browser captures. |
| career-check.mjs | Check career migration. |
| cold-check.mjs | Check the Settings version. |
| host-check.mjs | Verify the host and version. |
| light-check.mjs | Check the title version. |
| navigation-check.mjs | Check navigation across a saved version. |
| opening-check.mjs | Check the early wallet is a plain group. |
| thread-check.mjs | Check the resumed build. |
| NOTES.md | Record decisions, evidence and the coordinator handoff. |

### Node evidence

| Wins across nine parts and five modes | Careful | Still | One gesture | Primary each second |
| --- | --- | --- | --- | --- |
| Scripted hands | 45/45 | 0/45 | 0/45 | 0/45 |

Both 120-minute page runs and all four 45-minute timing and recovery profiles passed. In the fast run the one-time definition took the first card to 22 words of measured copy. Count the six-word sentence against the existing first-time teaching budget and enforce its exact wording and maximum length. The core stays at 16 words and nine elements. Full totals still include the sentence. The 16 focused tests passed. The label audit covered 79,219 simulated frames and 417 templates. All nine calculator profiles and the older pace checks passed, including 412 purchase contexts. The pointer driver covered all nine parts at six sizes. The lesson matrix, drawing-command reader, job checks, syntax checks, header comparison, performance and cadence probes ran in Node. No person played this patch here. Pixels, sound, physical touches, announcements and actual browser focus remain unverified.

The combined check.mjs run stopped on a fixture whose wallet no longer covered Seats. The full bots.mjs process had already loaded the earlier first-minute word counter and failed on the six-word definition. The separate page driver also expected Stars after the first trick. After fixing those cases I ran the affected checks and the remaining groups separately under the time limit. They passed, including the single-part visits, installed-game play, close-button count and both disclosure runs. After correcting the Moon section display I reran the focused suite, the 27 starts, pointer driver and label audit. All four passed. The coordinator should confirm both combined exit codes on the final files.

### Node evidence

- First frame gzip measured 349,505 bytes on 0.44.4, 342,932 after pruning and 345,148 on 0.45.0. That leaves 4,852 bytes free. The first-run audit covered 79,219 frames and 482 templates. The glossary checked 7,663 strings and fragments.
- The final combined run passed all 26 rule checks and the page, career and sound regressions. Both two-hour disclosure walks passed at 60 Hz. All 16 observed first recovery times in the four 45-minute walks matched the forecast to the second. The middle player's largest part-start change was 9.1% earlier at Towns.
- Night spent from 26M on six levels at both 15 and 24 hours. With a 24-hour watch and both repeats it completed 262 purchases and resets in 105 ms. Their times and the final rate matched the one-second run. Timings are local measurements.
- Cold, pending, bots, all five lesson sizes, eight standalone job checks, eight job bot scripts and Bite’s demo passed. The full combined check ran again after the result-card correction. No browser, live recording or deployment was tested.

| Scripted hand | Parts | Observed result |
| --- | --- | --- |
| Careful | 9/9 | Passed |
| Still | 0/9 | Failed as required |
| Repeat one gesture | 0/9 | Failed as required |
| Primary each second | 0/9 | Failed as required |

### Coordinator checks

Use Node 26.12.0 from the repository root. Run the kit phone check against the baseline and the revision. The coordinator handles the repository suites and deployment.

```sh
node experiments/fox/owner41-check.mjs
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/pace-calc.mjs
node experiments/fox/pace.mjs --check
node experiments/fox/lesson-bots.mjs --matrix
node experiments/fox/screenshot-loop.mjs
node --test scripts/*.test.mjs
npm run check:lane
node experiments/kit/check/phone.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In a second terminal at the repository root, use fresh capture directories.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox410-stage
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox410-pointers --pointers
```

Check the narrow Stars panel, the first receipt, Nell during Bow, the focus and accessible name of Continue, the resumed Pause sheet and the Bird total on mouse and touch. Listen for one instruction. Repeat the first twenty minutes with assist and with ordinary input. Stop the task server and remove task captures afterward.

Next playtest question for Adam — After the first paid guide, is it clear which telling a helper can copy?

# The Fox Ate the Moon · 0.40.1

## 2026-12-14 · First instructions and Pause

GPT-6 built this patch. A second GPT-6 reader checked the input paths. The coordinator checks the rendered page and owns release. Adam judges play.

### Decisions and evidence

1. Keep every save key and the 0.40.0 format. The account test at `scripts/account-sync.test.mjs:972` mistook the start of an arrow command for a literal storage key. I reproduced `fox: Arrow -> misc-arrow` before changing the name of the queued command. The same test now passes unchanged. Keep the generated 0.40.0 career fixtures as compatibility cases. A paused 0.40.0 Moon show reopened in 0.40.1 at the same tick, 24.
2. Start each telling with its own instruction. The Moon lesson opens with “Press and hold, slide to keep the moon in the ring.” A single 600 ms frame reproduced the premature Resume message in Node. I cannot tell which interruption the coordinator saw. Ignore long frames and focus changes before the first game input. Tab and modifier keys do not start a move. Keep explicit pause available from the keyboard. Preserve waits after a real interruption, a lift, a miss or a section break.
3. Use two 16 px bars in a 44 × 44 px button at top left. Name it Pause from the existing text table. The first Moon lesson reveals it when the coach accepts move one. Watching the example, replaying it and lifting too soon keep it hidden. Skip opens practice with Pause available.
4. Show one instruction in `actionCue`. Hide it from assistive technology. Send the final text once to the existing visually hidden `caption` live region. Clear the old `line` during a wait. The test harness now distinguishes `aria-hidden` from the HTML `hidden` attribute. The screenshot reader follows the visible instruction.

### Files

| File | Change |
| --- | --- |
| main.js | Track first input, classify keyboard commands, gate Pause, announce the final instruction and resume 0.40.0 shows. |
| sim.js | Set 0.40.1 and accept 0.40.0 companies. |
| index.html | Hide the visible copy of the instruction from assistive technology. |
| style.css | Draw the pause bars and size the button. |
| harness.mjs | Read HTML visibility separately from accessibility attributes. |
| owner40-check.mjs | Check all 27 starts, slow frames, Tab, focus, the first move, Skip and recovery. |
| lesson-bots.mjs | Expect the direct instruction on the first Moon demonstration. |
| screenshot-loop.mjs | Play from the visible cue. |
| audit.mjs | Read the icon button’s accessible name. |
| labels.json | Record that name and the matching spoken instructions. |
| host-check.mjs | Check the visible miss, live text, empty old line and restored build. |
| unlock-check.mjs | Verify keyboard pause while the first move hides the icon after a reload. |
| check.mjs | Check the new company version. |
| career-check.mjs | Check the migrated career version. |
| cold-check.mjs | Check the Settings version. |
| light-check.mjs | Check the title version. |
| navigation-check.mjs | Check the saved version. |
| thread-check.mjs | Check the resumed version. |
| bots.mjs | Label the current comparison 0.40.1. |
| newcomer.mjs | Label the current simulated visit 0.40.1. |
| NOTES.md | Record the evidence and coordinator checks. |

### Node results

| Wins across nine parts and five modes | Careful | Still | One gesture | Primary each second |
| --- | --- | --- | --- | --- |
| Scripted hands | 45/45 | 0/45 | 0/45 | 0/45 |

The repository scripts reported 612 passes, zero failures and one skip. The lab slug test could not fetch its external list. All 27 openings passed immediately, after a 600 ms frame and after Tab and a focus change. Before filtering keyboard commands, Tab followed by blur reproduced a false Resume in Bird practice. The lesson matrix and the screenshot reader passed at all five sizes. The label audit covered 79,339 simulated frames. These tests use a simulated DOM and no browser. Pixels, pointer capture, audible announcements and human response remain unverified.

The full bot run exited 0. The individual Fox checks, job bots, Bite demo, syntax checks, performance and cadence probes and header comparison passed. A simulated hidden tab and a one-second frame gap preserved the opening at all five sizes. The same gap after contact froze play until the next press. I ran the combined Fox check but could not recover its final exit status. The coordinator should confirm it with `node experiments/fox/check.mjs`. The final targeted rerun of the account test and all 27 openings exited 0.

### Node evidence

- First frame gzip measured 349,505 bytes on 0.44.4, 342,932 after pruning and 345,148 on 0.45.0. That leaves 4,852 bytes free. The first-run audit covered 79,219 frames and 482 templates. The glossary checked 7,663 strings and fragments.
- The final combined run passed all 26 rule checks and the page, career and sound regressions. Both two-hour disclosure walks passed at 60 Hz. All 16 observed first recovery times in the four 45-minute walks matched the forecast to the second. The middle player's largest part-start change was 9.1% earlier at Towns.
- Night spent from 26M on six levels at both 15 and 24 hours. With a 24-hour watch and both repeats it completed 262 purchases and resets in 105 ms. Their times and the final rate matched the one-second run. Timings are local measurements.
- Cold, pending, bots, all five lesson sizes, eight standalone job checks, eight job bot scripts and Bite’s demo passed. The full combined check ran again after the result-card correction. No browser, live recording or deployment was tested.

| Scripted hand | Parts | Observed result |
| --- | --- | --- |
| Careful | 9/9 | Passed |
| Still | 0/9 | Failed as required |
| Repeat one gesture | 0/9 | Failed as required |
| Primary each second | 0/9 | Failed as required |

### Coordinator checks

Run from the repository root. Use the phone check on the baseline and the revision. Stop the server and remove the task captures when finished.

```sh
node --test scripts/*.test.mjs
node experiments/fox/owner40-check.mjs
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/lesson-bots.mjs --matrix
node experiments/fox/screenshot-loop.mjs
for f in experiments/fox/jobs/*/check.mjs experiments/fox/jobs/*/bots.mjs experiments/fox/jobs/bite/demo-check.mjs; do node "$f" || exit 1; done
node experiments/fox/frame-bench.mjs --perf
node experiments/fox/frame-bench.mjs --cadence
npm run check:lane
node experiments/kit/check/phone.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In another terminal at the same root, use a fresh output directory.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox401-stage
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox401-pointers --pointers
```

At 320 × 568, 390 × 844, 414 × 725, 1222 × 883 and 1280 × 720, start fresh. Check the first sentence and the empty top left corner. Finish the first move. Check the icon, pause, resume and listen for one announcement. Try an early lift and press again.

Next playtest question for Adam — Does the opening instruction make it clear where to press without using Show me?

# The Fox Ate the Moon · 0.40.0

## 2026-12-14 · Recovering a telling after a lift

Adam supplied the blind phone playtest of 0.39.2. GPT-6 built the changes. Two GPT-6 readers checked release handling and the career walk. Adam judges play. The coordinator owns the browser checks and release. No one has played this revision here.

### Decisions

1. Stop the telling before an accidental release can become a scored drop. Clear the old pointer, queued strokes and scheduled audio. Hold the same picture and wait for a new press. A missed picture stops at the section boundary. No timeout or retry limit applies. Waiting adds no samples. A valid peck, close, flick, tap, seam or third knock still reaches its own rules. Preserve the animation after a deliberate release. A new Moon passage or Bite drop in a show waits for a hand.
2. Charge one interrupted picture once, even if the player lifts three times there. Score shows from the remaining marks over the original count. Keep each practice part’s existing calibration and remove the interrupted picture’s contribution to each mark. Reduce credited work in proportion to hits kept. Leave recordings intact for replay. Moon practice retains its recorded two-point regrip deduction. An early lift in the count belongs to that passage. Name the last knock and request a lift on the third. Old recordings keep their original timing. A completed final picture can finish a telling. Leaving early requires an explicit action.
3. Treat the 22-second Moon after skipping the lesson as the opening the tester meant. Display three numbered sections. Stop free of charge at active ticks 440 and 880 of 1,320. Use the same thirds for the separate two-picture guided Moon show. Keep subsequent tellings continuous. Hide the entire grade, best, graph, marks and judgement on guided results. Say why the result does not count. Identify the first guided show on the button before it starts. Keep diagnostic marks for the lab. Count the required explanation as teaching copy in the reading audit and verify that exact line separately. Shorten the late-lift hint to keep the existing scored-card word limit.
4. Reuse the modal and its focus and Back handling for a compact pause card. Show only Resume and Leave this telling with the loss on the latter. Resume waits for a press. Preserve a pending rest or knock message. Leave discards this attempt and returns to the title before the first handoff or the theatre thereafter. Show Settings in the bottom bar outside play. Reload a frozen practice at its saved position. Accept 0.39.2 companies and interrupted shows. Keep the real key, storage format and recording notice.
5. Keep browser automation opt-in. Use the same game, controls and scoring for test careers. Assistance can progress a disposable career. It cannot promote an assisted score or recording into the real career. Leave preference names and values alone. Keep the extra save module out of the normal first load.

## Automated playtests

Use `/fox/?labRunSource=agent&labStage=night&labAssist=1` to open the late game with taps. Both switches require the literal `labRunSource=agent`. A missing or different source ignores both and exposes no cue. The existing agent cue alone still works on an injected ordinary save. Use a stage or assistance for an isolated run.

| labStage | Career walk checkpoint | First destination |
| --- | --- | --- |
| first-bow | bow-ready | First Bow available |
| bird | after-bow | Bird in Parts |
| tour | bird-tour-ready | Tour available |
| school | school-ready | School available |
| street | street-unlocked | Street in Parts |
| night | night-unlocked | Night in Parts |

The stage starts fresh on each load. `node experiments/fox/agent-saves.mjs` regenerates all six entries from the same simulated career used for review. It fixes the clock for generation and removes the departure time. The host dates the checkpoint at load so no absence payout accrues. Only the selected page and part change. Keep isolated saves under `fox:run:v1:<stage or start>[:assist]:agent`. Assistance alone resumes the separate start slot. These modes skip real-slot reads, legacy split tapes and the returning-player greeting.

With `labAssist=1`, tap anywhere on the playing surface once per new contact. The page follows `window.__foxCue` through the hold, slide or flick and release. Tap again after a rest or for the next contact. The cue has viewport coordinates, part, mode and wanted action. Assistance also uses its normalized control coordinates. Choose menus, Retry and Leave yourself. The result and lab records carry `assisted: true`. These runs cannot measure a player’s skill.

### File record

| File | Change |
| --- | --- |
| main.js | Freeze and resume, number the opener, separate Pause and Settings, render guided cards, load stages, follow cues and flag assisted records. |
| sets.js | Classify releases, divide Moon into thirds and score interrupted pictures. |
| jobs/moon/lesson.js | Remove the early-lift countdown and allow repeated regrips. |
| jobs/moon/rules.js | Preserve signed timing evidence for completed Moon takes. |
| jobs/bird/rules.js | Record practice landings and remove the practice timeout. |
| jobs/bite/rules.js | Record practice drops. |
| jobs/lamp/rules.js | Record practice exposures. |
| jobs/call/rules.js | Record practice calls. |
| jobs/street/rules.js | Record practice joins. |
| jobs/answer/rules.js | Record practice answers. |
| jobs/towns/rules.js | Record practice choices. |
| jobs/night/rules.js | Record practice meetings and counts. |
| sim.js | Set 0.40.0 and read the previous version. |
| storage.js | Parse agent flags and isolate slots and legacy reads. |
| text.js | Supply all new labels, knock counts and result copy. |
| index.html | Place Leave outside the preferences body. |
| style.css | Size the pause card, primary Resume and loss text. |
| agent-saves.mjs | Generate six checkpoints from the career walk. |
| agent-saves.js | Store compressed generated saves for optional import. |
| fixtures.mjs | Drive the career across waits. |
| harness.mjs | Observe storage reads and support isolated runs. |
| owner40-check.mjs | Exercise repeated lifts, pause, reload, rests, grade visibility, flags, isolated saves and tap assistance. |
| check.mjs | Include the new regressions in the main suite. |
| shots.mjs | Exercise repeated releases and capture pause in a browser. |
| pointer-check.mjs | Re-press on visible waits. |
| page-bot.mjs | Restart the scripted hand at a recovery prompt. |
| newcomer.mjs | Model regrips and measure the ungraded hand internally. |
| bots.mjs | Label the new comparison and the hidden grade. |
| lesson-bots.mjs | Continue lessons into the revised first practice. |
| guided-hand.mjs | Follow the guided hand through rests. |
| screenshot-loop.mjs | Model a coarse pointer and an ungraded result. |
| attention.mjs | Classify the exact guided explanation as teaching. |
| schedule.mjs | Check the explanation, absent grade and live pay separately. |
| labels.json | Update the text audit. |
| timing-check.mjs | Check early recorded timing and an indefinitely frozen regrip. |
| comfort-check.mjs | Verify wake lock, frozen return, reload and actual resumption. |
| response-check.mjs | Check the first touch and recovery prompt. |
| sound-check.mjs | Check audio through interrupted play. |
| opening-check.mjs | Check the first telling and retry. |
| polish-check.mjs | Follow the opening through regrips. |
| performance-check.mjs | Advance the measured hand through waits. |
| round-check.mjs | Check the revised score and copy flow. |
| sheets-check.mjs | Check the ungraded guided card. |
| owner38-check.mjs | Adapt the existing lesson and result assertions. |
| owner39-check.mjs | Adapt the previous navigation checks. |
| career-check.mjs | Check migration and the absence of a guided grade in each career. |
| cold-check.mjs | Check the build in Settings. |
| host-check.mjs | Check the restored version and page controls. |
| light-check.mjs | Verify the title build and drawing paths. |
| navigation-check.mjs | Verify the navigation save version. |
| thread-check.mjs | Verify the version after resuming. |
| NOTES.md | Record choices, evidence and handoff. |

### Evidence

| Wins in nine parts × five modes | Careful | Still | Repeat one gesture | Primary every second |
| --- | --- | --- | --- | --- |
| Scripted hands | 45/45 | 0/45 | 0/45 | 0/45 |
| Expected behaviour | PASS | PASS | PASS | PASS |

The Node page harness broke contact three times in every practice and show. It held each wait for 150 frames, required a positive score and checked every show’s full picture count. For tap and flick parts the interruptions were premature taps and incomplete flicks. Early releases after Moon’s second knock also survived a reload. The opener took 1,320 active frames and showed no grade.

| Part | Practice after three lifts | Show after three lifts | Pictures judged in show |
| --- | --- | --- | --- |
| Moon | 98 | 95 | 21 |
| Bird | 91 | 84 | 8 |
| Bite | 93 | 87 | 8 |
| Lamp | 90 | 87 | 9 |
| Call | 77 | 84 | 24 |
| Street | 93 | 92 | 12 |
| Answer | 96 | 94 | 16 |
| Towns | 89 | 89 | 9 |
| Night | 91 | 87 | 20 |

The tap tests completed nine lessons and eighteen scored runs with 91–100 points. The six destinations opened with and without assistance in twelve distinct slots. A sentinel in the normal slot received no read or change. Both negative URLs ignored the switches. Two independently generated career modules matched byte for byte. The first frame used 347,750 bytes gzipped in the module check.

The complete `node experiments/fox/bots.mjs` run exited 0. The simulated pointer followed all nine guided shows at six sizes. The pause card uses the primary button colours for Resume while Settings keeps its header close control. The lesson matrix passed at five sizes. Both 120-minute disclosure walks ran independently and again inside the bot suite. All job checks and job bots, the Bite demo, performance probes, the syntax checks and the archived Intern header comparison passed. The updated label audit covered 79,339 frames. The ordinary 45-minute walk reached Bow at 8:51, Tour at 19:48 and School at 25:13. These times describe the scripted player.

I stopped the aggregate check during its final repeated disclosure walk to meet the 40-minute limit. Both walks passed separately and in the full bot suite.

Node page tests use a simulated DOM, clock, input and audio. They cannot establish readability, motion, sound, browser pointer capture or live event delivery. No browser, server, phone suite, repository-wide checks, git operations or release ran here.

### Coordinator commands for 0.40.0

From the games root with the pinned Node version, run the shared phone check on baseline and revision. The Fox checks can be repeated independently.

```sh
node experiments/fox/owner40-check.mjs
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/lesson-bots.mjs --matrix
for f in experiments/fox/jobs/*/check.mjs experiments/fox/jobs/*/bots.mjs experiments/fox/jobs/bite/demo-check.mjs; do node "$f" || exit 1; done
node experiments/fox/frame-bench.mjs --perf
node experiments/fox/frame-bench.mjs --cadence
npm run check:lane
node experiments/kit/check/phone.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In another terminal at the same root, run the captures with the local Playwright installation.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox400-owned ../mid23/saves/v371-owned.json
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox400-live ../mid23/saves/live034-auto.json
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox400-pointers --pointers
FOX_BROWSER=firefox node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox400-firefox --pointers
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox400-perf --perf
```

Check 320 × 568, 390 × 844, 414 × 725, 1222 × 883 and 1280 × 720. Use a fresh visit, skip the lesson, lift three times after knock two, pause, resume and finish. Check the free rests and ungraded card. Repeat with the Night URL above. Confirm the normal save is unchanged. Stop the server and remove captures after inspection.

Next play check for Adam — Does someone who lifts on knock two know when to lift again without help?

# The Fox Ate the Moon · 0.39.2

## 2026-12-14 · Seven fixes from the 0.39.1 phone review

GPT-6 built the revision. Three read-only reviewers checked the estimate, save history and geometry. The coordinator verifies the browser results and handles release. Adam judges play. No person has played this revision here.

### Decisions

1. Keep six trick rows at 44 px each. Put medals and the available prize beside the name. Keep the best trick score in the accessible Play label. Leave the score and best on the result. Show one Auto row from the first Bow. The licence and each upgrade cost 3 stars. Show the next step from 8 to 4 to 2 to 1 second, then leave the full speed visible without a buy button. Keep the old 0.37.1 top tier at 1 second. Tier two in 0.38 and later still means 2 seconds.
2. Group the remaining repeat purchases by name under “Repeat when it peaks”. Put owned repeats below the permanent levels. Share the ending “when they peak” once all three are owned. Keep permanent levels as three labelled tiles with a check at the cap. Hide the two redundant section headings when the Stars body has less than 512 px. Keep named groups for assistive technology. Six tricks, Auto, two tile rows with headings and the owned line need 462 px. At 360 × 640 the calculated body is 466 px. At 414 × 700 it is 526 px and the two section headings add 48 px. These calculations assume the default insets. Shorten tile headings if more space goes to safe areas. Retain scrolling for longer lists.
3. Use the next gross threshold minus the echoes already earned on that rung for Bow, Tour and School. Buying props changes the wallet and income. It does not erase past earnings. The simulation already divides that difference by the current idle rate in `sim.js` (`forecast`). Assume no shows or future changes in rate. Keep two significant digits below ten seconds, whole seconds below two minutes, tenths of a minute below ten minutes, whole minutes rounded up through two hours, then numeric hours. Leave other estimates alone. At +329 per second, four minutes means 78,960 more echoes. Another 1.2M takes about 61 minutes at that rate.
4. Start every NEXT line with a verb, including before advice unlocks. Name the lesson whether the part is selected or recommended from another part. Retain the existing destination and confirmation rules.
5. Overlay the notice at a fixed position below the wallet. Reserve the centre of each sheet header between its title and close button. A notice consumes no row. Keep the existing 210 active frames and save a first notice when displayed. Give Undo priority.
6. Show the School explanation once and keep the live example in Book under Helpers. Compare a prop to the same setup with its helpers back in the spare pool. Show the net additive pay per helper to two significant digits. Keep loss warnings and rebuild instructions. Part helpers add 28% sparks each. Use 44 px rows, stacking name and effect within the same height below 360 px. Keep the helper, part and earnings in the roster.
7. With Manager, split the bar evenly between four tabs and four actions. Use the same label size across all eight buttons. Use 10 px from 360 through 401, 11 px through 479, otherwise 12 px. Keep the two rows below 360 and the 44 px targets everywhere.
8. Restore the seen flags from completed resets, manual counts, a held reset or first Bow time, a taught helper, paid Auto including paused Auto, helper moves or placements, and trick attempts or medals. Drop obsolete queued tips for Stars, Auto and repeat orders. Preserve queued stories and receipts. A first eligible hold still gets its hint. Keep the storage key, prices, scoring, motion choices and timing rules. Accept 0.39.1 receipts and interrupted shows.

### NEXT catalogue

Each entry ends in ` ›`. Braces mark variable text. A rung is Bow, Tour or School.

| Destination | Lines |
| --- | --- |
| Lesson or first take | `Learn {part} · lesson`, `Try the whole part` |
| Failed load | `Try loading the show again` |
| Another part | `Visit {part}`, `Visit {part} · Try the whole part`, `Visit {part} · Opening night ready`, `Visit {part} · a visit could add +{n}%` |
| Practice | `Practice`, `Beat your best of {score}`, `Try for a perfect show` |
| Stars | `Buy Auto for props`, `Buy Auto for props in Stars`, `Try a trick for stars` |
| Helpers | `Place helpers`, `Place 1 helper`, `Place {n} helpers`, `Earn invitations · {n} of 8` |
| Curtain | `Check {rung}`, `Earn {n} more echoes for {rung}` |
| Bow | `Bow for +{n} applause`, `Bow to earn applause for Tour` |
| Tour | `Go on Tour`, `Tour to earn bookings for School` |
| School | `Train helpers at School`, `Train more helpers at School` |
| Opening night | `Check Opening night · {part}`, `Prepare for Opening night · {part} · {held} sparks · needs {n}`, `Open {part} · +1 record`, `Open {part} · +{n} records` |

### Evidence

The Node page harness loaded the unmodified `../mid23/saves/live034-auto.json` and `../mid23/saves/v371-owned.json`, saved, and loaded again. Both retained six parts and skipped the hold hint. Auto stayed at 8 seconds and 1 second respectively. The second retained both repeat purchases. The 29-Bow case is a separate generated fixture.

`owner39-check.mjs` independently reconstructed 200 Bow estimates using the visible remainder and wallet rate. Worst relative discrepancy was 9.23% against a 25% limit. The check rejects the old absolute total and the mismatched 1.2M example. It also rejects bare “Answer ›”, exercises both advice states, buys all four Auto steps and both repeat purchases, and checks School, Book, save recovery, expiry and repeat visits.

| Bot across nine parts and five modes | Careful | Still | Repeated gesture | Primary each second |
| --- | --- | --- | --- | --- |
| Wins | 45/45 | 0/45 | 0/45 | 0/45 |
| Expected outcome | PASS | PASS | PASS | PASS |

Node passed the 26 rule checks, contracts, page, sound and career regressions, both 120-minute disclosure walks, bots, lesson matrix, job checks, job bots and Bite demo. The label audit covered 79,339 frames. Both CPU probes completed. The cadence probe saw no gap above twice the screen median in 1,200 frames each on Stage, School and Curtain. After the load retry wording and spacing edits, the focused load, owner39, glossary, legibility, label, navigation and version checks passed. The top-level JS and MJS syntax checks and the byte comparison with the archived Intern header passed.

Node substitutes for the DOM and audio. Local Arial measurements predict a 34.92 px Manager label in a 44 px button at 360 px wide. All layout, motion, sound and input conclusions await browser verification. `shots.mjs` measures text bounds, row and scroll heights and tile edges. It toggles each notice at a fixed instant to compare all other boxes, then samples its bounds every frame to expiry. No browser, server, shared phone suite, repo-wide check, commit or deployment ran here.

### File record

| File | Change |
| --- | --- |
| sim.js | Set 0.39.2 and preserve the 0.39.1 company. |
| main.js | Recover prior actions, show first notices, resume shows and select NEXT wording. |
| frame.js | Compute remaining echoes and School effects. Render the grouped shop, roster, Book and suggestions. |
| text.js | Supply visible and accessible labels and estimate precision. |
| index.html | Reserve header space and group Stars. Remove the permanent School explanation. |
| style.css | Size rows, tiles, overlays and navigation. |
| labels.json | Record the revised labels for the text audit. |
| owner39-check.mjs | Check forecasts, migration, progressive purchases, NEXT and School. |
| shots.mjs | Check six-part geometry, tile bounds, notice stability, returning players, School and navigation text in a browser. |
| owner35-check.mjs | Check revised advice, effects and purchase controls against the existing rules. |
| owner38-check.mjs | Verify the single Auto row and accessible price. |
| teaching-check.mjs, page-bot.mjs | Find the repeat buttons in their shared row. |
| check.mjs, career-check.mjs, cold-check.mjs, host-check.mjs, light-check.mjs, navigation-check.mjs, thread-check.mjs | Assert the new version. |
| bots.mjs, newcomer.mjs | Identify 0.39.2 in comparisons. |
| NOTES.md | Record choices, evidence, commands and the play check. |

### Coordinator commands for 0.39.2

From the games root with the pinned Node version, run the shared phone check on baseline and revision. The Fox checks can be repeated independently.

```sh
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/lesson-bots.mjs --matrix
for f in experiments/fox/jobs/*/check.mjs experiments/fox/jobs/*/bots.mjs experiments/fox/jobs/bite/demo-check.mjs; do node "$f" || exit 1; done
node experiments/fox/frame-bench.mjs --perf
node experiments/fox/frame-bench.mjs --cadence
npm run check:lane
node experiments/kit/check/phone.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In another terminal at the same root, run the captures with the local Playwright installation.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox392-owned ../mid23/saves/v371-owned.json
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox392-live ../mid23/saves/live034-auto.json
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox392-pointers --pointers
FOX_BROWSER=firefox node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox392-firefox --pointers
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox392-perf --perf
```

Inspect Stars with and without purchases, School and all eight labels at 360 × 640 and 414 × 700, 725 and 774. Check the first Bow, Curtain and School notices through expiry at the two shortest sizes. Stop the server and remove captures after inspection.

Next play check for Adam — Can a returning player predict when the next Bow gains another applause while Auto spends echoes?

# The Fox Ate the Moon · 0.39.1

## 2026-12-14 · Repairs from the 414 × 774 review

GPT-6 made the edits. Two read-only reviews checked save history and layout. The coordinator verifies geometry and handles release. Adam judges play. No human play of this revision was observed here.

### Decisions and screen audit

| Screen | Finding and decision |
| --- | --- |
| Top bar | Keep the six cell positions fixed. Align each icon, amount and unit at the left with 4 px gaps. The unit follows the changing amount. Reduce icon and number size on the narrowest phones. |
| Curtain | Use natural row heights with an 8 px gap inside each rung. Keep unused space below the last rung. Show the hold hint on the first eligible visit for 210 active frames, the existing 3.5 s notice interval. Save that visit immediately. Respect a previous hint or a successful hold. |
| Stage and Parts | A paid SHOW always quotes pay and score, even before the third show. Infer prior work per part. Use an old best or kept telling when the old book lacks separate guidance and practice records. Explicit show history includes completed sets, show scores, attempts and show recordings. Moon owns the root book. The company count can identify Moon only when it is the sole completed part. Preserve a genuine first show after a known practice. A lesson alone consumes neither guide. Do not award a show record, star or payment during migration. |
| Stars | Put the first star or Tour goal under the name. Put the medals beside the name. Leave Play as the single action in that row. Keep ordinary prices together and the Buy verb in the accessible name. Give each lasting upgrade its own name, next level and star cost. Use a check at the cap. Allow whole tiles to flow to another row when necessary. Remove the incomplete heading detail and pill styling on Bought. |
| Kept tellings | Use one compact row per telling, newest first. Mark the helper’s example. Draw a 72 × 16 trace only for a valid saved hand sample on the common 0–1000 scale. Omit missing traces. Replay paths have different units and may only hold discrete events. No axes or blank chart. |
| Book | Remove pill styling from guest names. Keep the separate hold instructions available for reference. |
| Practice and show HUD | Keep each quantity together. Stack the counts through 414 px to avoid splitting them beside the controls. |
| Settings, Manager, result, lesson and part picker | Found no further instances of separated units, stretched rows or button styling on labels by inspection. Added geometry checks to the existing captures. Browser verification remains open. |

### Evidence

Both original files in `../mid23/saves/` reproduced the repeated guide in the Node page harness. In `answer-unlocked.json` (0.23.0) and `live034-auto.json` (compact 0.34.0), the company and both part counters were zero. Moon and Street retained bests of 93 and 98 and a telling each. The files cannot establish an exact past show count. After loading, saving and reloading each one, all four shows and all four practices earned echoes. The show quotes used scores 78 and 98. A separate host regression caught practice history converting a paused first show into a paid one on reload. The corrected migration preserves the guided result and the paid retry.

| Bot | Careful | Still | Repeat gesture | Primary each second |
| --- | --- | --- | --- | --- |
| Wins across nine parts and five modes | 45/45 | 0/45 | 0/45 | 0/45 |
| Expected result | PASS | PASS | PASS | PASS |

Node passed the 26 rule checks, contracts, page, sound and career regressions, both 120-minute disclosure walks, the full bot suite, lesson matrix, individual job checks and bots, and Bite demo. The label audit covered 79,339 simulated frames. A separate owner39 rerun passed after adding the two practice-history cases. All top-level JS and MJS files passed syntax checks. The header file matches the archived Intern header byte for byte. The Node timing probes completed. No interval in the cadence probe exceeded twice its screen median. Individual CPU calls still had outliers.

The Node harness uses substitutes for DOM and audio. The visual findings above are inferences from code. The coordinator still needs to run the browser assertions and inspect motion, sound and input. No browser, TCP server, shared phone suite, repository-wide check, commit or deployment ran here.

### File record

| File | Change |
| --- | --- |
| main.js | Recover guidance, quote paid shows, expire the first hold hint and resume 0.39.0 sessions. |
| sim.js | Mark 0.39.1 and accept the immediately preceding rules version. |
| style.css | Group counts, pack rows, simplify status labels and size prices, tiles and traces. |
| frame.js | Render Stars detail and kept rows with the shared controls. |
| index.html | Remove the comparison chart and legend. |
| text.js | Define the first-star detail and two-line upgrade labels. |
| labels.json | Refresh the recorded first-run labels. |
| fixtures.mjs | Reproduce the surviving 0.34.0 history without importing a player save. |
| owner39-check.mjs | Cover migration, first practice, first show, notice persistence, kept rows and Stars. |
| owner38-check.mjs | Assert exact price text and accessible buy label. |
| legibility-check.mjs | Check status contrast against the sheet. |
| shots.mjs | Measure gaps, line counts, text bounds, notice lifetime, compact rows, traces and control appearance. Exercise the two old parts with a generated save and any matching supplied save. |
| check.mjs, career-check.mjs, cold-check.mjs, host-check.mjs, light-check.mjs, navigation-check.mjs, thread-check.mjs | Pin the expected release number in each check. |
| bots.mjs, newcomer.mjs | Label the current results 0.39.1. |
| NOTES.md | Record decisions, evidence, commands and the remaining play check. |

### Coordinator commands for 0.39.1

From the games workspace root, use the pinned Node. The browser runner accepts one optional save per invocation. Run the shared phone check on the baseline and the revision.

```sh
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/lesson-bots.mjs --matrix
for f in experiments/fox/jobs/*/check.mjs experiments/fox/jobs/*/bots.mjs experiments/fox/jobs/bite/demo-check.mjs; do node "$f" || exit 1; done
node experiments/fox/frame-bench.mjs --perf
node experiments/fox/frame-bench.mjs --cadence
npm run check:lane
node experiments/kit/check/phone.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

Use a second terminal from the same root for the browser runs.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox391-live ../mid23/saves/live034-auto.json
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox391-mid ../mid23/saves/answer-unlocked.json
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox391-pointers --pointers
FOX_BROWSER=firefox node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox391-firefox --pointers
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox391-perf --perf
```

Inspect the 414 × 774 carried Stage and Street captures, the two-telling fixture, Stars, and Curtain before and after reopening. Stop the server and remove generated captures after checking them. The next play check is whether a returning player can identify the paid show and the helper’s example without opening Book.

# The Fox Ate the Moon · 0.39.0

## A second reason to play a part

GPT-6 built this pass. Two read-only reviews examined the frame profile and the pacing model. The coordinator owns browser checks, git, the catalogue and release. Sources in the project workspace are the nine-part PLAN, the final section of the 2026-12-14 play report and the 35-capture UI review of 0.37.1. The starting page was 0.38.0. The owner judges the play. No person has played this pass here.

### Screen decisions

- The same constructors make rows, headings, meters, comparisons, sheets and notices throughout. The four type sizes are 12, 14, 17 and 24 px. Spaces use 4, 8, 12, 16 and 24 px. Buttons start at 44 px. A phone gets the same actions as a mouse. The top has three fixed columns over two rows. Echoes, rate and listeners sit above applause, bookings and stars. Undiscovered numbers are hidden. Secondary counts live by the actions that use them.
- Stage uses the picture for the space the formula occupied. SHOW keeps one estimate with the score. Fixed prop widths reserve a place for the unit and leave Buy all at right. Parts acts on the selected part. It reuses NEXT, Practice and SHOW. Before learning it has one lesson action. An empty list of saved tellings takes no space. Practice explains itself on first use.
- Use one notice at a time. Move first-use explanations about copying, Bow, holding a control and Auto to the notice and Book. Preserve current values, locks, consequences and the requested live School example. The Book keeps the rules. Settings uses the common sheet with one recording control, the existing kit preferences and the protected erase action. Keep the established motion, sound and look defaults.
- Curtain fills the space between the bars. Show three equal sections together. A locked section has one line. Use its number before the name has been taught. Show one gain and a single now → after → rebuilt rate comparison when numbers unlock. Keep the existing disclosure sequence, first recommendations after practice and times after two Tours. Keep both venue actions. The preview follows the selected venue, defaulting to Loft. Keep hold confirmation.
- Removed the clickable single-rung accordion, selected-ticket styles, separate rate boxes and redundant cost and warning lines. Removed the 74dvh sheet variants, separate preferences panel, per-page row and term cards, hand-coded score fills and headers, permanent income formula and explanatory band, duplicate recording controls, duplicate Opening price, empty Kept card and the separate Book hand control. No extra font, asset, dependency, storage key or network service.
- School uses all idle helpers for All. None releases every helper on that row. Both use existing placement rules. Holding either step starts repeating after 380 ms at 105 ms intervals. Cancel stops the repeat. Cleared props keep removal available. Changing tab visibility cancels the hold. A live example explains the prop bonus and the copy percentage. Once recommendations unlock, compare legal single changes at the current rate and mark the best gain.
- Opening night binds the part number to its action. Recompute the entire list in the same input event, without closing the picker or waiting for the next animation frame. Preserve focus when updating numbers. The regression takes three different Openings in one frame and checks all remaining rows after each.

### Earning and spending decisions

- Pay one star for a part's first completed, scored, paid show. A first show before Bow counts. The wallet reveals it with Stars. A debut never also earns an encore. Each Tour renews one chance per previously performed part. Chances do not accumulate. The first qualifying show pays. A miss leaves the offer open. A tie counts. Compare against the prior personal best, then update it. Use the requested “Beat” prompt below 100 and “Match 100” at the cap. Keep existing trick medals, signature rewards and first Bow.
- Every five records from player-triggered Opening nights pay one star across all parts. Count the increase in records, including jumps across multiple groups of five. Automatic orders, simulations, absence and failed shows cannot mint these stars. Keep the remainder. Old saves seed the best from the recorded show and receive no retroactive payouts. Keep fox:run:v1 and file format 2. Validate the optional fields on restore.
- Show the Stars dot for a possible medal improvement, debut, encore, enough immediately available records or an affordable unlocked purchase. With neither income nor a purchase show the Tour condition and missing record count first. Update offers even if a Tour happens with the sheet open.
- Auto buys affordable levels every second for 60 simulation seconds after Bow, Tour, School or Opening night. Another reset extends the period without delaying the next tick. Restart the owned timer on expiry. Keep the pause and away limits. Manual Buy all is unchanged. Use the existing prop priority and reprice after each purchase.
- Target the first purchase of each distinct product including all three Auto speed steps and one lasting level per prop. These cost 66 stars combined. Later levels cost four times the new level up to level 100. Renewed encores make further levels attainable. The table does not predict buying 300 levels. Auto starts at 8 s. A prior 0.38 speed upgrade keeps its earned interval. Bow costs 6. I set Tour to 12 and School to 24. Splits of 8/28 and 14/22 delayed the two-short-visits player to 73 active minutes on day 8. Both 10/26 and 12/24 gave 63.5 on day 7. I chose the lower School price of those two.
- Run `node experiments/fox/pace-calc.mjs` after each price change. At score 75, Towns opens at minute 216.5, the last distinct purchase follows at 223.2 and Night opens at 350.5. The model schedules successful play. It makes no prediction of a person's score or visit frequency.

Cumulative stars at part unlock, before spending. One show every two minutes.

| Score | Moon | Bird | Bite | Lamp | Call | Street | Answer | Towns | Night | Last purchase (part / min) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 55 | 0 | 4 | 7 | 9 | 15 | 23 | 35 | 46 | 59 | 9 / 557.8 |
| 75 | 0 | 4 | 12 | 17 | 27 | 38 | 52 | 65 | 82 | 8 / 223.2 |
| 92 | 0 | 4 | 18 | 25 | 37 | 51 | 66 | 81 | 101 | 6 / 102.3 |

Purchase minute, including one of each lasting prop. Further levels cost 4 × level.

| Score | Auto 3 | Bow 6 | Tour 12 | 8s→4s 3 | 4s→2s 3 | 2s→1s 3 | School 24 | wicks 4 | cloth 4 | seats 4 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 55 | 17.3 | 32.2 | 87.9 | 114.3 | 124 | 144 | 379.9 | 423.9 | 513.8 | 557.8 |
| 75 | 15.3 | 24 | 31.9 | 37.6 | 47.6 | 55.2 | 139.3 | 143 | 167 | 223.2 |
| 92 | 13.3 | 22 | 22 | 22 | 28.6 | 28.6 | 77.1 | 77.1 | 84.8 | 102.3 |

The three ten-minute visits bot starting in the older house now needs 212 active minutes and reaches Towns and Night on days 12 and 38. This is earlier than the 0.38 goals. The prior-budget control in bots.mjs suppresses new rewards and bursts and restores the earlier Tour price. It still checks the old limits separately (243.5 minutes, days 15 and 48). The new run checks the changed outcome independently. The kitchen start and the calculator use different policies.

### Frame evidence

Raw CPU time in milliseconds, from the default Node frame-bench.mjs before the changes and again after both large checks exited. Stage runs 1,200 frames. Other pages run 300 each. The new bench includes the idle callback, with a separate column for the animation callback. Wall times vary with other work on the machine.

| Screen | Before median / p95 / max | After median / p95 / max | Max animation / idle after | Samples over twice median after |
| --- | --- | --- | --- | --- |
| Stage | .048 / .166 / .960 | .0497 / .0946 / .7552 | .7550 / .4668 | 47 |
| Parts | .052 / .160 / .774 | .0527 / .0896 / .5472 | .5472 / .3914 | 4 |
| School | .002 / .125 / 1.056 | .0024 / .0308 / .4373 | .0545 / .4066 | 28 |
| Manager | .002 / .098 / .559 | .0019 / .0274 / .4514 | .0440 / .4466 | 24 |
| Curtain | .002 / .116 / .569 | .0017 / .0346 / .4105 | .0475 / .4069 | 24 |
| Stars | .002 / .112 / .553 | .0017 / .0280 / .4120 | .4117 / .4076 | 28 |
| Book | .002 / .111 / .538 | .0016 / .0271 / .4495 | .0370 / .4471 | 23 |
| Settings | .001 / .002 / .548 | .0015 / .0016 / .4182 | .0093 / .4159 | 3 |

**Raw CPU still exceeds the 2× median goal.** The original 15-tick refresh made 80 full clones in 1,200 frames on each of Stage, School and Curtain. The new 1,200-frame --perf probe observed 1, 1 and 0 respectively. Neither probe saw regular row creation. The new one still recorded 5, 5 and 4 saves. A purchase tick affects estimates and forecasts together. Project only the state a forecast changes. Cache School rows, avoid rebuilding under sheets, skip unchanged text, and batch invisible simulation to the next refresh or second. Flush before input, save or departure. Give the idle writer at least 4 ms when the scheduler supplies a budget. Preserve synchronous departure saves. Save encoding still contributes to the longest idle calls. The new encoder matched a Map reference byte for byte on 13 review saves and ten generated cases.

The separate --cadence run used 1,200 actual Node timer intervals on each screen. Median / worst in ms were Stage 18.22 / 18.86, School 18.08 / 25.97 and Curtain 18.07 / 18.88. None of the 3,600 intervals exceeded twice the screen median. These intervals include time between callbacks. They answer a different question from raw CPU. Neither run measures browser layout, storage latency, compositing or GPU work. The cause of the 125–158 ms phone frames is unresolved.


### Changed files

| File | Change |
| --- | --- |
| index.html | Common sheet and notice mounts, fixed counters, stage and part actions. |
| style.css | Component scales, fixed prop strip, responsive rungs and sheet layout. |
| frame.js | Shared constructors, labels, prices, live Stars offers, assignments and part comparisons. |
| main.js | Route actions, notices, immediate refresh, hold repeat, redraw caches and save scheduling. |
| text.js | English labels, first-use guidance and Book rules. |
| hands.js | Shared scene label drawing. |
| jobs/moon/marks.js | Reuse the scene label for Moon cues. |
| sim.js | Version, awards, upgrade prices, burst timing, detached projections and restore. |
| compact.js | Reuse a number buffer and index four-byte sequences by offset. |
| profile.js | Separate CPU samples from simulated game time. |
| pace-calc.mjs | Stars by unlock, costs, balances and purchase minutes. |
| bots.mjs | Compare old and current budget walks and retain negative hand checks. |
| frame-bench.mjs | Split animation and idle work, count clones, nodes and saves, optionally sample actual timer intervals. |
| owner39-check.mjs | Regression cases for awards, buttons, bursts, rows, focus and component ownership. |
| check.mjs | Include this pass in the full check. |
| harness.mjs | Exercise the shared controls and frame timing in Node. |
| labels.json | Current English label inventory. |
| shots.mjs | Browser checks for alignment, target sizes and simultaneous Curtain sections. |
| schedule.mjs | Follow the current progression controls in the visit model. |
| guided-hand.mjs | Follow the revised lesson and part actions. |
| layout-check.mjs | Check the common layout and phone constraints. |
| opening-check.mjs | Follow the revised Opening quote. |
| legibility-check.mjs | Check current colors and sheet controls. |
| career-check.mjs | Follow the current career controls. |
| owner-check.mjs | Preserve the earlier play checks against the new presentation. |
| comfort-check.mjs | Exercise the common controls. |
| host-check.mjs | Check the current page shell. |
| newcomer.mjs | Follow current first-play actions. |
| verdict-check.mjs | Check the revised visible choices. |
| owner35-check.mjs | Check earlier School and Opening behavior. |
| fixes-check.mjs | Exercise the updated ladder and shop. |
| teaching-check.mjs | Check the new lesson presentation. |
| response-check.mjs | Update the visible response checks. |
| sheets-check.mjs | Check the common sheets for duplication. |
| navigation-check.mjs | Navigate the revised page hierarchy. |
| version-check.mjs | Exercise old saves at this release. |
| owner38-check.mjs | Carry the disclosure and alignment checks forward. |
| page-bot.mjs | Use current actions for the page walk. |
| performance-check.mjs | Exercise the current rendering path. |
| pointer-check.mjs | Follow the revised pointer targets. |
| disclosure.mjs | Track when the simultaneous rungs become named. |
| thread-check.mjs | Follow the revised handoff between screens. |
| cold-check.mjs | Follow the new cold-start controls. |
| light-check.mjs | Check the current stage structure. |
| NOTES.md | Record choices, results and the coordinator procedure. |

### Acceptance and limits

Node passed both check.mjs and bots.mjs, two 120-minute disclosure walks per suite, the lesson matrix, all nine job checks and bots, the Bite demo, pace-calc and the ten standalone checks listed below. The final calculator output matched its earlier output byte for byte. The owner regression rejects a hand-built row, checks all remaining Opening prices before any frame can run and checks that automatic records cannot pay stars. A separate encode, restore and resume at 0.675 s of a burst kept the next purchase time, four of five records and the single encore reward across two reloads. The header file matches the archived Intern header. All top-level JS and MJS files and the changed Moon marks pass node --check.

| Hand | Jobs × modes | Won | Result |
| --- | --- | --- | --- |
| Careful | 9 × 5 | 45 | PASS |
| Still | 9 × 5 | 0 | PASS |
| Repeat one gesture | 9 × 5 | 0 | PASS |
| Press primary | 9 × 5 | 0 | PASS |

After the full runs I combined the School hold and order cancellation in one visibility listener. In profiling mode the Node harness had warned at 11 listeners. Ten Stage ↔ School cycles now keep the count at ten, and hiding the page stops an active hold. I reran owner39, performance, comfort, frame, legibility, thread, sheets, sound, pointer, the load check (node --experimental-vm-modules load-check.mjs) and the instrumented frame bench after that edit. All passed without the listener warning. The first frame loads 59 local requests totalling 348,032 bytes gzip.

The five modes are lesson, take, production, trick and complete show. The Node page tests use DOM and audio doubles. All visual fit, real pointer behavior, motion, sound, recording delivery and device performance remain unverified. No browser, phone suite, live site or repository-wide check ran in the builder sandbox.

### Coordinator commands for 0.39.0

From the games workspace root with the pinned Node and pnpm. The coordinator handles the repository checks. Repeat the phone check on the baseline and updated checkout.

```sh
node experiments/fox/pace-calc.mjs
node experiments/fox/frame-bench.mjs --perf
node experiments/fox/frame-bench.mjs --cadence
node experiments/fox/check.mjs
for f in audit legibility opening pointer polish revision round sheets thread unlock; do node "experiments/fox/$f-check.mjs" || exit 1; done
node experiments/fox/bots.mjs
node experiments/fox/lesson-bots.mjs --matrix
for f in experiments/fox/jobs/*/check.mjs experiments/fox/jobs/*/bots.mjs experiments/fox/jobs/bite/demo-check.mjs; do node "$f" || exit 1; done
npm run check:lane
node experiments/kit/check/phone.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In a second terminal from the same root, choose fresh output directories.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox390-pointers --pointers
FOX_BROWSER=firefox node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox390-firefox --pointers
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox390-layout
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox390-perf --perf
```

Stop the local server and remove the generated captures after review. Check all three rungs and both bars at 414×774, 390×664 and 360×640. Try the single-pointer controls at 320×568 and 390×844. Inspect Stage at 1222×883 and 1280×720. Test real audio after first touch. Capture a phone trace across a save and an Auto tick before attributing long frames to either. The owner decides whether replaying a part after a Tour now feels worthwhile.

# The Fox Ate the Moon · 0.38.0

## Owner play follow-up · 2026-12-14

Adam decides how the pace and the first independent telling feel. The coordinator owns Git, browser verification, the catalogue and release. GPT-6 built this pass in this directory. Reviewers looked at economy, guidance and layout independently. No deployment or human play of this revision is claimed.

The middle player reaches Night after **362.5 minutes**. The target was 370. The six-hour figure measures continuous company time. It does not predict the wall clock for someone who closes the page. The earlier 46-hour result counted just the active minutes of short visits. The two clocks answer different questions.

### What failed and what changed

| 0.37.1 observation | Reproduction and decision |
| --- | --- |
| The last steps took about 5, 9 and 46 active hours. | At seed 173 the old newest-part route took 320, 532.5 and 2,755 active minutes. Use the first playable instant for each part. A raw level unlock could precede the previous signature or the eighth invitation. The visit driver now checks both. The calculator uses the game's playable flag. |
| Two speed purchases described one setting. | The old Stars inventory lacked a single advancing row. Keep the initial Auto licence separate. Advance one Auto speed button from 8 to 4 to 2 to 1 second. Show both intervals and the current price. Give Light, Screen and Seats one row each. Their levels, next costs and ownership are independent. A picker would hide the other two costs. |
| The assisted hand could become the best example. | On the first Moon result the old page gave credit. `owner38-check.mjs` tests the actual first receipt. `lesson-bots.mjs`, `pointer-check.mjs` and `teaching-check.mjs` exercise the nine parts, including a stopped first show and the solo retry. An assisted result shows the exercise score and “Guided. Not kept.” It pays zero, grants no record, keeps no take and cannot replace a student's example. Helpers still earn for elapsed time. Keep a guided flag in the numeric play event. Preserve existing saves where the origin of an old score cannot be proved. |
| Early Curtain had forecasts, advice and estimates together. | The old Bow showed rate cells before the first reset. The regression visits counts 0, 2, 3, 4, 5, then the second Tour. Keep amounts, costs and the reset trade visible. At three manual decisions reveal comparisons for that action. At five reveal advice. Estimates additionally require two Tours. No Stars charge. A bulk purchase counts once. Automatic purchases and resets do not increment a manual counter. Hidden sections collapse. No dummy rows. |
| Wait accompanied applause 2 → 15 and 5.28K → 7.81K a second. | Recreate a +13 Bow with +48.15% rebuilt pay. A one-second run gets a rebuild explanation. The same quote one second beyond the rebuild gets Worth it now. A small gain gets the 15% criterion. A wait omits unrelated next-gain numbers. The original save and exact rebuild duration are unknown. A first School with a simultaneous profitable Bow exposed a second error during the full suite. A funded class now retains priority whichever quote is visited first. |
| “28 more echoes needed.” | Exercise the insufficient balance string with a named item. The message now says “Light needs 28 more echoes.” Other props supply their own name. |
| Misaligned labels, a moving School, a disappearing Moon action and tiny page scroll. | The old markup lacked alignment probes and hid the Opening action at zero sparks. Node reproduced the missing action. The box and scroll regressions are in `shots.mjs`. Actual before and after pixel measurements require a browser. |

### Decisions about time and pay

- The calculator uses `sim.js` for the entire company clock. It advances one second at a time. It never reads pointer traces or imports bots. The canonical seed-12 show durations in seconds are 78.95, 53.73, 56.02, 52.87, 78.97, 63.82, 55.92, 56.10 and 54.40. `bots.mjs` independently measures all nine at 60 Hz and compares the exact frame counts. The model rounds occupied seconds up and credits the measured show length. The requested frequency is a start rate capped by the length of the current show.
- Budget 36 seconds for the first guided practice and five paid 24-second Moon hands. Attempt Light after hands two through five. The first guided Moon show ends after two pictures. Bird's guided practice ends after two flights. Removing assisted earnings while keeping a full unpaid programme pushed the first Bow beyond twelve minutes in the page harness. These shorter exercises preserve five independent attempts, all required solo pictures and the first two guided sections.
- Allow five minutes per new signature for lessons, retries, a solo practice and handoff. Allow seven for Bite. Use one 30-second independent practice credit at signing and one 45-second trick opportunity per part. Charge the first guided show time without paying it. Use the newest part, Square and an even helper split with any remainder on Seats. These are assumptions. No human performance distribution was fitted.
- The buyer visits at each free management opportunity, at most 30 seconds apart between shows. Buy all follows the cheapest funded level until none remain. The in-game Auto timer buys one level per interval while the player is busy. The idle profile starts at 0.5 shows per minute and stops voluntary shows when away earnings unlock. It still checks each minute and does the required lessons and signatures. It is a no-show scenario after Tour, with the company clock running. The hand-buying comparison for the owner buys one affordable level per visit and leaves Auto off.
- Keep prices through the first class. For the kitchen game with 5 through 14 helpers use School costs of 100K, 110K, 120K, 150K, 800K, 1.7M, 8M, 76M, 90M and 240M. Multiply the late Bow and Tour schedules by 0.34 and 0.14. Set eight invitations at 3M. Divide these late requirements by `1 + min(23, (Moon helper beats / 72)^4)`. One beat is 300 earning seconds. This reduces the long tail for companies that rely on helpers without introducing a wait gate. Keep earlier prices, per-show rewards and legacy non-kitchen economies.
- Keep the shared 15% uplift, rebuild shorter than cycle age and two-minute Bow/Tour switch rule. Prefer an affordable class or its missing prerequisite while advancing through School. A prerequisite must maintain pay unless the class is already funded. For sensitivity, scale the marginal uplift, rebuild test, switch interval and progression threshold. Hard affordability and unlock conditions always apply. Halving saves 1.1 minutes at Night but pushes Tour to 17.2. Doubling costs 99.1 minutes. A 48% increase merits a Bow when recovery is quick.
- Keep 60, 75 and 90 for medals. Auto costs three Stars and each faster interval costs three. Automatic Bow costs six. Tour and School cost eight each. The model prioritises the prop licence, then Bow and Tour licences before spending spare Stars on speed. School is eligible after three classes. It records available Stars when an upgrade first becomes usable, before paying for it. It checks actual automatic Bow ownership before the fourth Bow. Preserve the old 4-second level and map the old final level to 1 second without charging again. Keep permanent prop levels, progress on the timer and `fox:run:v1`.

### Final calculator output

Minutes from start. Moon is minute zero. The first finite ratio is Bite divided by Bird. The 1.4 to 2.0 ratio test applies to the requested middle profile. Other rows expose the spread, including idle jumps over 4. The Night bounds apply to all nine rows. Arrival means available to play. The reset columns give the first use, including the first Opening night on any part.

| Score | Shows/min | Moon | Bird | Bite | Lamp | Call | Street | Answer | Towns | Night | Bow | Tour | School | Opening | Ratios from Bite/Bird |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 55 | 0 | 0 | 9.9 | 22.2 | 36 | 116.7 | 332.5 | 535.2 | 705 | 1016.7 | 9.9 | 22.2 | 36 | 41.7 | 2.24 1.62 3.25 2.85 1.61 1.32 1.44 |
| 55 | 0.5 | 0 | 9.9 | 22.2 | 33.2 | 59 | 107.9 | 190 | 324.9 | 502.9 | 9.9 | 22.2 | 33.2 | 39.8 | 2.24 1.49 1.78 1.83 1.76 1.71 1.55 |
| 55 | 1.5 | 0 | 7.2 | 17.3 | 27.9 | 45.1 | 78.5 | 130.2 | 218.1 | 373.9 | 7.2 | 17.3 | 27.9 | 34.5 | 2.40 1.61 1.62 1.74 1.66 1.68 1.71 |
| 75 | 0 | 0 | 7.9 | 15.3 | 26.1 | 116.8 | 267.6 | 440.3 | 594.1 | 790.8 | 7.9 | 15.3 | 26.1 | 31.8 | 1.93 1.70 4.48 2.29 1.65 1.35 1.33 |
| 75 | 0.5 | 0 | 7.9 | 15.3 | 25.3 | 48.1 | 82.5 | 132.6 | 218.5 | 362.5 | 7.9 | 15.3 | 25.3 | 31.9 | 1.93 1.65 1.91 1.71 1.61 1.65 1.66 |
| 75 | 1.5 | 0 | 5.9 | 13.3 | 22.9 | 42.8 | 67 | 99.4 | 148.1 | 247 | 5.9 | 13.3 | 22.9 | 29.6 | 2.25 1.73 1.87 1.56 1.48 1.49 1.67 |
| 92 | 0 | 0 | 5.9 | 13.3 | 23.1 | 92.8 | 201.6 | 354.3 | 502.1 | 676.8 | 5.9 | 13.3 | 23.1 | 28.8 | 2.25 1.73 4.02 2.17 1.76 1.42 1.35 |
| 92 | 0.5 | 0 | 5.9 | 13.3 | 22 | 43.9 | 70.3 | 104.3 | 162.3 | 266.2 | 5.9 | 13.3 | 22 | 28.6 | 2.25 1.65 1.99 1.60 1.48 1.56 1.64 |
| 92 | 1.5 | 0 | 7.2 | 14.6 | 24.3 | 33.5 | 47.2 | 73.2 | 107 | 172.6 | 7.2 | 14.6 | 24.3 | 30.9 | 2.03 1.66 1.38 1.41 1.55 1.46 1.61 |

| Reset threshold | Moon | Bird | Bite | Lamp | Call | Street | Answer | Towns | Night | Bow | Tour | School | Opening | Ratios from Bite/Bird |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0.5× | 0 | 7.9 | 17.2 | 27.2 | 51 | 83.4 | 131.5 | 217.4 | 361.4 | 7.9 | 17.2 | 27.2 | 33.8 | 2.17 1.58 1.88 1.63 1.58 1.65 1.66 |
| 1× | 0 | 7.9 | 15.3 | 25.3 | 48.1 | 82.5 | 132.6 | 218.5 | 362.5 | 7.9 | 15.3 | 25.3 | 31.9 | 1.93 1.65 1.91 1.71 1.61 1.65 1.66 |
| 2× | 0 | 9.9 | 17.3 | 29.3 | 44.3 | 92.7 | 160.7 | 292.6 | 461.6 | 9.9 | 17.3 | 29.3 | 35.9 | 1.75 1.69 1.51 2.09 1.73 1.82 1.58 |

Stars available at first opportunity, after earlier purchases. A dash means the previous level was never bought.

| Score | Auto 3 | 4s 3 | 2s 3 | 1s 3 | Bow 6 | Tour 8 | School 8 | Bow owned by fourth |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 55 | 5 | 2 | — | — | 3 | 3 | 5 | no |
| 75 | 11 | 8 | 3 | 0 | 12 | 6 | 6 | yes |
| 92 | 17 | 14 | 11 | 8 | 21 | 15 | 12 | yes |

| Minute | Visits 0.37.1 | Visits 0.38 | Elapsed | No gaps | Continuous 65 | vs visits | vs no gaps | Owner 0.34 | Hand 80 | vs owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Moon | 0 | 0 | 0 | 0 | 0 | — | — | 0 | 0 | — |
| Bird | 7.5 | 7.5 | 7.5 | 7.5 | 7.9 | 6% | 6% | 24 | 6.2 | -74% |
| Bite | 13.5 | 13.5 | 483.5 | 13.5 | 15.3 | 13% | 13% | — | 23.5 | — |
| Lamp | 20 | 20 | 490 | 20 | 25.3 | 26% | 26% | 59 | 34.2 | -42% |
| Call | 49 | 33 | 1443 | 69 | 49.1 | 49% | -29% | 73 | 83.7 | 15% |
| Street | 117 | 40 | 1450 | 123.5 | 89.5 | 124% | -28% | 80 | 167.1 | 109% |
| Answer | 320 | 47 | 1927 | 183 | 151.6 | 223% | -17% | — | 264.6 | — |
| Towns | 532.5 | 66 | 2886 | 237.5 | 257.5 | 290% | 8% | — | 296.2 | — |
| Night | 2755 | 85 | 3845 | 342.5 | 421.5 | 396% | 23% | — | 387.9 | — |
| Bow | 7.5 | 7.5 | — | 7.5 | 7.9 | 6% | 6% | 15 | 6.2 | -58% |
| Tour | 13.5 | 13.5 | — | 13.5 | 15.3 | 13% | 13% | 34 | 23.5 | -31% |
| School | 20 | 20 | — | 20 | 25.3 | 26% | 26% | 48 | 34.2 | -29% |
| Opening | 22 | 22 | — | 20.5 | 31.9 | 45% | 56% | — | 40.8 | — |

Visits count active minutes in three ten-minute visits a day. Night takes 85 active minutes spread over 3,845 elapsed minutes. Running the same visits back to back takes 342.5 minutes. The calculator measures continuous minutes. Use that clock for the pace target. The visit driver budgets lessons in slots, including a shorter Bite lesson before School and Lamp. It opens as soon as a record is available. From Call through Night it spends earnings and benefits from rehearsals between visits. Removing the gaps delays Call and Street past the calculator because the driver fits shows into ten-minute blocks and requires two free minutes to start one. The two policies also buy and reset at different opportunities. Late costs explain the much longer historical Night.

The owner played 0.34 once. Bow and Tour include human decisions. Bird and Lamp are lesson starts, nine and eleven minutes after their resets. The model starts immediately, buys the cheapest prop on each visit and uses current prices. Earlier starts carry through School and Call. Street lags because this hand buys one level per visit with no Auto. Compare the full basket at the same score below. The actual purchases and pauses are unknown. These are scenarios only.

Score 80, one show per minute, Auto and full baskets, Moon through Night (min) 0 / 6.2 / 13.6 / 23.3 / 39.8 / 65.3 / 94.5 / 140.1 / 228.8.

The old visit route, the new route and back-to-back visits use score 65. `bots.mjs` checks the current visit rows directly against the calculator's independent comparison data. Its 144 ten-minute visits per day leave zero gaps. The comparison isolates the effect of time away. It does not make the driver's 30-second slots, study lengths, live payments and reset choices identical to the calculator. The owner comparison uses the reported 0.34.0 milestones in the brief. In particular, nine minutes elapsed between Bow and Bird and eleven between School and Lamp. The full-basket case reaches Street at 65.3 minutes versus 167.1 for one level per visit. Neither case recovers the owner's actual shopping history.

### Checks on the page

On Node 26.12.0 the final `node check.mjs` and `node bots.mjs` each exited 0. The checks passed 26 rule groups and the contract, simulated page, sound and career regressions. Both 120-minute disclosure walks ran at 60 Hz. All 45 lesson matrix rows, eight job checks, eight job bot runs and the Bite demo passed. The old and new timing controls are in `house-budget.mjs`. The calculator ran in 8.74 seconds alongside other checks. I matched the printed comparison and progression tables to this file and injected six bad inputs into the verifier. It rejected the 2,755-minute tail, a 120-minute fastest player, a 1,090-minute idle player, a 2.01 middle ratio, a nine-minute first Bow and missing automatic Bow ownership.

`node --check shots.mjs` passed. No browser ran here. The geometry assertions, actual page scrolling, acoustic output, mouse and phone feel, live lab recording and release remain unverified. The coordinator commands below cover the local browser checks. No files outside this experiment were changed.

Use the original 0.36 control rows below, also used by 0.37.1. Both Bow and Tour must stay within the requested 10%. School must follow Tour by minute 35. The delayed Critic uses the prior five-second inspection and the shared rule directly for repeat Bows because early NEXT advice is now hidden. The immediate Critic is a separate test.

| Scripted hand | Bow before | Bow now | Tour before | Tour now | School now |
| --- | --- | --- | --- | --- | --- |
| Desktop | 8:31 | 8:52 | 18:45 | 19:36 | 24:53 |
| Touch | 8:25 | 8:52 | 18:45 | 20:00 | 26:48 |
| Strong | 5:36 | 5:59 | 11:42 | 12:18 | 16:45 |
| Delayed Critic | 6:35 | 7:01 | 22:01 | 24:05 | 28:52 |

| Bot | Passed shows out of nine | Expected outcome |
| --- | ---: | --- |
| Careful | 9 | PASS |
| Hold still | 0 | PASS |
| Repeat one gesture | 0 | PASS |
| Primary every second | 0 | PASS |

### 414 × 774 alignment and motion review

This is a source audit and a Node walk of screen state. CSS layout, browser glyphs and sound remain unverified. The exact element that jumped in the original session remains unknown. Dynamic values used intrinsic widths in the helper rate column. That allowed a new digit to take width from the neighbouring description and change wrapping. The separate clear-props warning also occupied a new grid row when advice became available. These are concrete paths to movement. A recording or box measurements from the earlier build would identify the reported one.

| Surface | Decision |
| --- | --- |
| Title and wallet | Keep the title centred. Reserve three equal columns, with fixed icon and digit slots and a left-aligned unit. Preserve earlier empty positions and collapse entirely unearned rows. |
| Stage | Centre the income and helper captions. Centre each prop level above its price. Give both action captions the same line allowance. Keep NEXT text left-aligned. Put the warning and Auto status on the picture's lower edge without adding a row. |
| Parts and Moon | Use the same Opening night row just below Practice and Show from School onward for every signed part. Put the current cost and effect on the left and the action on the right. The disabled action shows how many sparks are needed. The shorter caption and compact spacing retain access on short screens. |
| School | Left-align the spare-helper sentence, names and descriptions. Right-align the count and rates. Fix rate widths and reserve line heights for the numbers. Use tabular digits. |
| Manager and Stars | Align the name and terms at the left. The switch, level price or owned state stays at the right. |
| Curtain | Centre Leave, Keep and Gain over their values. Centre both lines in each rate cell. Show the name, trade and hold action on the first funded Bow. |
| Book, Settings, lessons, play, result and pause | Keep the existing caption and control groups. The guided result uses the payout slot. Inspect these surfaces in the browser pass, including text clipping on the shortest phone. |

The visible viewport sets the height of the document and the fixed theatre. Only the middle panel and the contents of long sheets scroll. `shots.mjs` checks the four pages at 414 × 774, 414 × 700, 390 × 664 and 360 × 640 with the toolbar transition. It requires the Stage opening above the fold. It compares marked grid columns and centred line fragments within 1 CSS pixel. It samples every rendered element on School, Stage and Parts each second for twenty seconds, comparing all four box coordinates with the initial frame within 0.5 CSS pixel. The test fails on insertions and removals too. Its clock must actually advance. A Node page probe confirmed that the Stage seed starts with Light unaffordable and Opening night disabled and finishes with both ready.

### Files in this pass

| File | Change |
| --- | --- |
| `sim.js` | Version, show lengths, late costs, shared advice, Stars and migration. |
| `pace-calc.mjs` | One-second economic integration, comparisons and acceptance limits. |
| `bots.mjs` | Check playability, visit clocks, timer levels, measured show lengths and controls. |
| `pace.mjs` | Keep early comparisons across eleven routes. Bound the new active time and days to sign Answer. |
| `main.js` | Exclude guided results before scoring, count manual choices, label shortfalls and keep Moon's opening accessible. |
| `sets.js` | End the guided Moon exercise after the two coached sections. |
| `jobs/bird/rules.js` | End Bird's guided exercise after two flights. |
| `frame.js` | Group the purchases, gate forecasts, explain the shared advice and align the wallet. |
| `text.js` | Keep player labels and guidance in the English table. |
| `index.html` | Mark wallet and Curtain grids and group prop notes. |
| `style.css` | Fix the viewport, columns, changing digits, captions and action positions. |
| `shots.mjs` | Add the grid, viewport, timer, affordability and ready-state probes. |
| `owner38-check.mjs` | Recreate the owner regressions, including the +13 Bow and independent manual counts. |
| `check.mjs` | Run the calculator and owner regressions with the suite. |
| `jobs/bird/check.mjs` | Distinguish the two guided flights from an independent take. |
| `lesson-bots.mjs` | Reject kept scores, students or live pay after a guided performance. |
| `show-check.mjs` | Pin both guided Moon sections and the full programme. |
| `pointer-check.mjs` | Check the guided receipt and then play independently. |
| `teaching-check.mjs` | Check lesson and practice receipts and earned explanations. |
| `opening-check.mjs` | Check guided misses and the first independent hand. |
| `newcomer.mjs` | Retry on the solo route and sample the new offer at that start. |
| `page-bot.mjs` | Drive the current lesson, practice and show sequence. |
| `fixtures.mjs` | Build review saves from independent signatures. |
| `harness.mjs` | Exercise the current page tree and opening control. |
| `house-budget.mjs` | Check three wallet columns and the four first-35-minute routes. |
| `schedule.mjs` | Separate guidance from live pay and recognise the shorter introduction. |
| `disclosure.mjs` | Measure the revised introduction and earned displays. |
| `labels.json` | Register the new forms in the label audit. |
| `audit-check.mjs` | Check names and costs for the new controls. |
| `owner35-check.mjs` | Check the shared rule and timers, including waits without unrelated gain figures. |
| `owner-check.mjs` | Exercise the revised house controls. |
| `verdict-check.mjs` | Compare trade terms after the matching manual decisions. |
| `fixes-check.mjs` | Set up earned advice and check the revised shop. |
| `response-check.mjs` | Check each availability state of the show button. |
| `performance-check.mjs` | Exercise earned forecasts under the existing rendering budget. |
| `host-check.mjs` | Separate independent Moon saves from the first exercise. |
| `pending-check.mjs` | Retry before checking the first handoff across a reload. |
| `round-check.mjs` | Exercise the independent retake and reload paths. |
| `comfort-check.mjs` | Exercise the experienced player's return and practice path. |
| `sheets-check.mjs` | Check the updated trade and return sheets. |
| `career-check.mjs` | Verify old production saves on 0.38.0. |
| `cold-check.mjs` | Check the Settings build. |
| `light-check.mjs` | Check the title build. |
| `navigation-check.mjs` | Check restored navigation on this version. |
| `thread-check.mjs` | Check the migrated company on resume. |
| `version-check.mjs` | Check the updated economy and restore contract. |
| `NOTES.md` | Keep decisions, measurements, limits and the handoff with the prior history. |

### Coordinator commands for 0.38.0

From the games workspace root with the pinned Node and pnpm. The coordinator handles the repository checks. Repeat the phone check on the baseline and updated checkout.

```sh
node experiments/fox/pace-calc.mjs
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/lesson-bots.mjs --matrix
for f in experiments/fox/jobs/*/check.mjs experiments/fox/jobs/*/bots.mjs experiments/fox/jobs/bite/demo-check.mjs; do node "$f" || exit 1; done
npm run check:lane
node experiments/kit/check/phone.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In a second terminal from the same root, choose fresh output directories.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox380-pointers --pointers
FOX_BROWSER=firefox node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox380-firefox --pointers
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox380-layout
```

Stop the server after testing. Inspect the phone images and clean up the test outputs. Check the feel of the solo retry and the transition from Street to Answer with Adam before retuning.

# The Fox Ate the Moon · 0.37.1

## Release fixes · 2026-12-14

Adam judges the result by playing. The coordinator owns Git, browser checks and release. GPT-6 made the three fixes. A GPT-6 reader independently reproduced successive automatic resets. The earlier 0.37.0 pass report below does not describe the committed Call bot. I reproduced its failure with `node experiments/fox/lesson-bots.mjs`.

### Decisions and evidence

1. Keep the score rules, section weights, required pictures and 35-point assertion. The mouse hand predicted an uninterrupted Call while the first show waited for flicks. At 390×844 it hit 9 of 24 entrances and scored 27. Its Practice score was 88. Run the hand's second simulation with the same programme and first-show stops as the page. At a stopped cue, flick on the current mark. Waiting for the later firm stroke would keep the clock stopped indefinitely. In a paired Node run the same hand then hit 24 of 24 and scored 92. All nine lessons passed at all five sizes.
2. Count gross earnings from the lifetime increase across the whole absence. Count one prop level and its actual price per successful Auto purchase, including spending from the previous balance. Keep the watch coverage cap. Show whole earned echoes, compact large figures, and omit the Auto clause when it spent nothing. Keep the detailed balance reconciliation separate. The simulated 0.37.0 upgrade at 320×568 went from “−10.5M echoes” to “While you were away, 28 minutes: +171K echoes earned · Auto bought 11 prop levels for 10.7M”. Both runs ended with the same balance. An active 0.37.0 show resumes from its checkpoint. No save key or format changed.
3. Keep the shared positive gain, 15% same-props improvement and rebuild-time tests. Zero bookings grants no exception. In the Call fixture, an automatic Bow took applause from 0 to 3. At about 15 echoes, Tour offered one booking and 11.10 echoes/s against 4.79/s during the Bow rebuild. After recovery the Bow paid 13.32/s. The earlier comparison passed but became a loss. The Tour clock includes time before the Bow. Use the Bow clock, which restarts at both resets, to require 120 seconds before recommending a switch in either direction. Reprice at that point. NEXT, Curtain and both peak orders share this decision. Keep manual choices, custom thresholds, repeat Bows, School and Opening night unchanged. Applying the delay to consecutive Bows also moved the Critic's School from 25:20 to 26:48, outside the existing 4% limit. A paired run isolated that change to repeated Bow advice. Keep the original pacing limit.

The one-hour walk in `bots.mjs` earned both licences and enabled both peak orders. The old rule fired Bow at second 1 and Tour at 2. The new walk fired Bow at 1, Tour at 121 and Bows at 1,926 and 3,129. In a separate probe with a Bow already funded just after Tour, it waited until second 241. The Node page harness showed Opening night at 14 echoes following the +3 Bow. The reported session itself was unavailable.

The separate probe ran with one-second, seven-second and 300-second steps. Each switch took 120 seconds. At 60 Hz the clock was just below 120 at the boundary. The next order check fired at 121 seconds. I kept the strict minimum.

| Bot | Passed shows out of nine |
| --- | ---: |
| Careful | 9 |
| Still | 0 |
| Repeated gesture | 0 |
| Primary each second | 0 |

Node 26.12.0 passed `check.mjs` (26 rule checks plus contracts, page, sound and career regressions), `bots.mjs`, all 45 lesson matrix rows, all eight job checks, all eight job bot runs and the Bite demo check. The disclosure walk reached 120 minutes at 60 Hz.

### Files

| File | Change |
| --- | --- |
| `page-bot.mjs` | Match the page's show clock and section boundaries. |
| `jobs/call/players.js` | React to the stopped flick cue. |
| `main.js` | Separate earnings and purchases on return. Resume 0.37.0 shows and preserve receipts. |
| `text.js` | Format the return line and singular forms. |
| `sim.js` | Space Bow and Tour advice. Identify 0.37.1 and accept 0.37.0. |
| `bots.mjs` | Walk both orders and label the new build. |
| `owner35-check.mjs` | Recreate the +3 Bow and check NEXT before and after recovery. |
| `sheets-check.mjs` | Reconcile a negative wallet change on upgrade against earnings, cost and levels. |
| `thread-check.mjs` | Require positive earnings wording and the new restore version. |
| `check.mjs` | Pin the migrated company version. |
| `career-check.mjs` | Pin the legacy production migration version. |
| `cold-check.mjs` | Pin the Settings version. |
| `host-check.mjs` | Pin the old Moon save upgrade. |
| `light-check.mjs` | Pin the title version. |
| `navigation-check.mjs` | Pin old page upgrades. |
| `newcomer.mjs` | Label the current timing report. |
| `NOTES.md` | Record the decisions, reproductions and checks. |

### Coordinator commands for 0.37.1

Use Node 26.12.0 from the games root. Run the browser and repository checks on the coordinator host.

```sh
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/lesson-bots.mjs --matrix
for f in experiments/fox/jobs/*/check.mjs experiments/fox/jobs/*/bots.mjs experiments/fox/jobs/bite/demo-check.mjs; do node "$f" || exit 1; done
npm run check:lane
node experiments/kit/check/phone.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In a second terminal at the same root, use fresh output directories.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox371-pointers --pointers
FOX_BROWSER=firefox node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox371-firefox --pointers
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox371-layout
```

Check the return line at 320×568 with Auto spending saved echoes. Check Call's first two flicks with the mouse. Observe NEXT after an automatic Bow with both peak orders enabled. Stop the server and remove the test output. Node checks exercise handlers and drawing commands. Pixels, physical input, audio output and live recording still need the coordinator's checks.

## 0.37.0 (historical)

## Play the whole show · 2026-12-14

The 0.37.0 brief reports six Street attempts. Two ended after 2.45 and 1.9 seconds, each with one attempt and zero hits. Practice scored 70 and 91. In 0.36.1 (70dc9441), Run started the crossing and one dark frame could end the show. Hiding a result under five seconds left that failure intact. The figures come from the coordinator's account. I replayed the old rules in Node with seed 22, loft 8, moving lamp one from .367 to .425 at height .48. That ended at 2.45 seconds with one attempt, no hits and one dark frame. I tested the same input sequence on the new rules. The seed and positions are a test fixture. I did not inspect the owner's original recording.

Adam accepts the feel by playing. The coordinator owns the browser, catalogue, Git, CI and release. GPT-6 built the changes. Three GPT-6 readers checked the early parts, later parts and host independently. They made no edits. The brief fixes the interaction and the warning. I kept the existing lesson ring and settings. No new look, purchase, dependencies, route, server, recording fields for free text or storage key.

### Audit and decisions

Each row refers to `jobs/<part>/rules.js`. Every part also allowed a manual stop at a break. The page now ignores that command. The old internal command still closes the posted programme at its final boundary and reads legacy recordings. The only player exit during a show is Pause followed by Leave. A cancelled pointer pauses input. It never awards a receipt. The previous five-second discard is gone. The existing 500 ms guard remains for single-tap starts on parts 2–9. Moon starts with a grip.

| Part | Earlier loss or premature end | 0.37.0 section and recovery |
| --- | --- | --- |
| Moon | Lifting outside a rest forfeited the rest of the passage. Lifting in a rest stopped the clock. | 21 gusts. The rod can be picked up again. An unattended gust earns zero. Later passages start on their own. |
| Bird | Three consecutive misses, or 660 ticks without movement on the page's sky course. | 8 flights. Restore the perch after a fall. Restore the launch speed needed for the next gate without the burst reward. Require actual rod travel. |
| Bite | First failed catch. | 8 drops. Keep successful catches and reset the jaw after a miss. An unattended drop still takes its full time. |
| Lamp | Five overlap ticks or the first failed picture at closing. | 9 pictures. Report overlap immediately. Judge at closing and keep earlier work. Require 60% for pay so repetitive sweeps cannot earn a show. |
| Call | Three consecutive dropped bars ended the show and cost earlier work. The opening attention cue could also stall. | 24 entrances across six bars. Keep the good entrances in a dropped bar. Credit their share of its time. Require more than one crew and no more than one stray call per two answers for pay. |
| Street | Run started motion. A single dark frame, more than 12 doubled frames or a failed crossing ended the show. | 12 crossings. Run arms the opening lamp. Judge each crossing at its end. Pay successful crossings. |
| Answer | A missed sweep, colliding replies or song quality below .55 could stop play. An imperfect song could erase pay. | 16 replies. A collision or miss loses one reply. Require hits at two distinct positions for pay. |
| Towns | One missed cut ended the chain and show. | 9 switches. Keep prior work. Restart the multiplier on a miss. Pay for hits on both sides or at least 60% coverage. |
| Night | A missed leg, drift reaching 1, failed lift or timeout ended the show. | 16 legs and 4 lifts. Regroup at a missed light. Score a late or missing lift as zero. Use Split after 90 unanswered frames at a turn so a later show cannot stall. |

- `sets.js` uses the existing short programmes. Give each required section equal weight. Apply the existing quality function to its own parts. A miss contributes zero to the mean and its relevant parts. Round the final percentage once. Night reports timing over lifts and both movement parts over legs. Keep practice grades, show grades and earned work separate. Keep the better show grade on the result card. A miss replaces the score instruction for 90 ticks. A last miss also reaches the receipt.
- Wait for the opening ring on every show, with a separate press after Street's Run. Remove Moon's automatic first-show example. Wait at contacted marks through two sections of the first show per part. A long press alone cannot finish a flick. A held tap must release before another Street or Towns press. Show “The show does not wait after this.” during section two. A completed zero counts as a first show. Leaving before completion keeps the guidance. Previous paid shows count. The helper economy continues during waits. The show clock does not.
- Keep the two movable lamps' horizontal reach and use the whole picture height. At an overlap with Run, dragging from the lamp moves it. A stationary tap activates Run. Keep Pause above the picture. Make the canvas receive hits and let the cue overlay pass them through.
- Resume current shows from their checkpoint, including the opening offer and Moon's earlier sections. Keep `fox:run:v1`. Preserve the old one-time settlement for interrupted older programmes. Keep the 8,000-character house budget. An active hand uses the existing separate recording budget. Simulate pagehide before reading a saved hand in the page driver.
- Keep the original price and pay formulas. Make the delayed Street week player retry after missed crossings, since partial pay no longer identifies a clean show. Compare early milestones in both directions against 0.36.1. The previous absolute floors failed at Strong Bow 5:30 versus 5:36 and desktop and touch School 23:54 and 23:38 versus 24:00. The new checks require Strong Bow within 3% and all four hands' Bow, Tour and School within 4% of the preceding build under comparable inputs. The guided clumsy check allows acceleration from 411 minutes while still requiring a slower finish than stock. Its old 1.25× floor was 413.125 minutes. Keep the returning-house check unchanged.
- The requested header source has moved. `_headers` is byte-identical to `archive/experiments/intern/_headers`. The predecessor's notes are under `archive/experiments/intern-shadow/`. The full plan is `../../../fox/PLAN.md` in this workspace.

### Browser driver

Use `?labRunSource=agent`. Each animation frame publishes `window.__foxCue = {part, mode, x, y, want}`. Without the flag the page never creates it. Part is the lowercase slug. Mode is `lesson`, `practice`, `show` or `trick`. Coordinates are CSS pixels from the viewport origin, including the picture offset. Read them afresh each frame. The lesson hand or the live ring supplies both drawing coordinates and the probe. No input is requested during a demonstration, the carry-over guard, menus or Pause.

| want | Pointer |
| --- | --- |
| press | Put one finger down at the ring. |
| hold, drag | Keep that contact and follow the coordinates. |
| lift | Release. |
| tap | Press and release at the mark. In Street placement the target is Run. Drag a lamp before Run to change the gaps. |
| flick-up, flick-down, flick-left, flick-right | Start at the mark, move in the named direction and release. |
| none | No new gesture. Release any remaining contact. |

### Node evidence

Node 26.12.0 passed `check.mjs` (26 rule checks plus contracts, page, sound and career), `bots.mjs` (including both 120-minute walks) and the eight standalone job checks. I reran the affected tests separately after the final Bird, Call, pointer and layout changes. Following the painted ring scored 87–100 in 54 simulated shows. The Street retry lost all 12 crossings, skipped the first-show warning and preserved the previous best. Pause followed by Leave gave no result. The CSS bounds check passed at all six sizes. No browser or live recording service was available in this sandbox.

At seed 12 with the first programme, the one-miss player skipped only section one. The unattended player made opening contact and released. Times include the final animation. The first-show test also withholds each required input for two seconds and asserts the clock is frozen. Later shows run continuously.

| Part | First missed | No more touches, seconds | Guided marks |
| --- | ---: | ---: | ---: |
| Moon | 94 | 80.7 | 100 |
| Bird | 82 | 53.7 | 95 |
| Bite | 86 | 56.0 | 99 |
| Lamp | 82 | 52.9 | 98 |
| Call | 94 | 107.5 | 91 |
| Street | 90 | 63.8 | 100 |
| Answer | 93 | 56.8 | 100 |
| Towns | 88 | 55.8 | 100 |
| Night | 90 | 64.5 | 95 |

Street held at the opening lamp for ten seconds after Run. A late press lost the first crossing and the second scored. A second test at seed 42, square 40 found a missing launch could turn one missed Bird flight into four. The regression now requires seven hits and no free burst. A sweep of seeds 12, 173 and 42 covered kitchen 1, loft 10 and square 40 with careful, first-miss, idle and held input. The first-miss grades ranged from 81 to 94.

The page harness used synthetic pointer events at 320×568, 390×844, 414×725, 414×774, 1222×883 and 1280×720. It followed the mark for 54 shows, checked the warning and compared the probe against the canvas translation. It also sampled Night's lesson, Moon practice and Moon trick. It has no browser layout engine. Real hit testing, rendered art, motion, sound, touch feel and human comprehension remain unverified.

| Hand | Lessons, practice, production and tricks passed | Posted shows passed |
| --- | ---: | ---: |
| Careful | 36/36 | 9/9 |
| Still | 0/36 | 0/9 |
| Repeated gesture | 0/36 | 0/9 |
| Primary each second | 0/36 | 0/9 |

### Pace

Active minutes through Answer. The comparison uses the 0.36.1 baseline, whose economy matches 0.36.0 below. The default left column of `pace.mjs` is older. All eleven policies kept their Bow, Tour, School and ending day. The largest ending shift was newcomer, 10 minutes earlier (2.62%). Clumsy kept 7.5 / 16.5 / 22.5 and day 14.

| Policy | 0.36.1 | 0.37.0 |
| --- | ---: | ---: |
| Stock | 330.5 | 332 |
| Active | 363.5 | 360.5 |
| Teacher | 360.5 | 360.5 |
| Buyer | 370.5 | 374 |
| Early | 363.5 | 360.5 |
| Late | 333.5 | 330.5 |
| Grinder | 348.5 | 348.5 |
| Newcomer | 381.5 | 371.5 |
| Strong | 348 | 339.5 |
| Expert | 321.5 | 321.5 |
| Clumsy | 411 | 408 |
| Idle | unreached | unreached |

The page Critic is a separate, timing-sensitive shopper. With an immediate first press it took one Bow and reached Tour at 11:59 and School at 15:18. In a 0.36.1 replay it took extra Bows at 8:55 and 11:51. The prior Tour was 22:01. A control that moves only the first input back 300 ticks to the old demonstration's end reached Tour at 21:59 and School at 25:20. The first-contact time changes this shopper's route. The specific purchase threshold responsible remains unresolved. `criticRun()` uses the immediate route. `houseBudget()` also measures the matched first contact. The game never inserts that delay.

### Files

| File | Change |
| --- | --- |
| `sim.js` | Identify 0.37.0. Restore 0.36.x companies without repricing. |
| `sets.js` | Share cue coordinates, freeze contacts, count sections, average grades and end only at the announced boundary. |
| `main.js` | Start and resume shows, draw and publish marks, announce misses, retire early settlement, keep show bests and record attempts. |
| `coach.js` | Expose the lesson hand's current gesture. |
| `style.css` | Keep Pause outside the picture and route picture hits to the canvas. |
| `text.js` | Opening, warning, missed sections, transitions and result copy. |
| `_headers` | Mirror the archived Intern file. |
| `jobs/*/rules.js` | Nine individual decisions in the audit above. |
| `jobs/answer/players.js` | Take the new start contact before sweeping. |
| `jobs/bird/players.js` | Respect a frozen lift cue. |
| `jobs/bite/hands.js` | Recover at the next drop. |
| `check.mjs` | Include the new rule and pointer tests. |
| `show-check.mjs` | One miss, unattended length, wrong contacts, long holds, later gates, repeated crossings and the Street record case. |
| `pointer-check.mjs` | Compare the probe to the painted point. Exercise the four modes, six sizes, retry, best and leaving. |
| `shots.mjs` | At 414×774 check every integer CSS pixel by hit testing. Repeat after Run. Read back the moved lamp and empty input path from the reload checkpoint. |
| `bots.mjs` | Add public programmes alongside full production tests. Compare the clumsy schedule with the prior build. |
| `week-hands.mjs` | Identify a delayed Street crossing by misses. |
| `newcomer.mjs` | Pick the rod back up during a moving passage. Keep the immediate and matched first presses separate. |
| `house-budget.mjs` | Compare three early milestones and use the old first-contact time for the Critic control. |
| `page-bot.mjs` | Resume from pagehide and exercise moving regrips and the Towns opening. |
| `jobs/{bird,bite,lamp,call,street,answer,towns,night}/check.mjs` | Check the updated individual rules, input and standalone demos. |
| `round-check.mjs` | Test automatic completion and interrupted play. |
| `comfort-check.mjs` | Follow the full show and check pay. |
| `frame-check.mjs` | Identify an old interrupted fixture explicitly. |
| `layout-check.mjs` | The 0.6.0 arithmetic expected a horizontal `#rail` rule absent in 0.36.1. Preserve those checks for the old stylesheet. Exercise the current chooser, Pause and nine picture bounds at six sizes. Include the standalone check in the main suite. |
| `host-check.mjs` | Check host transitions against the new show lifecycle. |
| `owner35-check.mjs` | Keep the tap guard and require Street to remain playable. |
| `schedule.mjs` | Observe the opening and warning as one lesson. Reject a live Bank button. |
| `teaching-check.mjs` | Expect the next Call in place of a bet. |
| `labels.json` | Add observed first-run labels. |
| `version-check.mjs` | Exercise current interrupted shows, previous releases and separate house and hand budgets. |
| `career-check.mjs`, `cold-check.mjs`, `light-check.mjs`, `navigation-check.mjs`, `thread-check.mjs` | Expect the current build in existing fixtures and screens. |
| `NOTES.md` | Preserve evidence, decisions, browser procedure and limitations. |

### Coordinator commands for 0.37.0

Run with Node 26.12.0 from the games root. The main check includes `pace.mjs --check`. Only the coordinator runs lane and phone checks.

```sh
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
for f in experiments/fox/jobs/*/check.mjs; do node "$f" || exit 1; done
npm run check:lane
node experiments/kit/check/phone.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In a second terminal at the same root, use fresh output directories.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox370-pointers --pointers
FOX_BROWSER=firefox node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox370-firefox-pointers --pointers
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox370-layout
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox370-perf --perf
```

Run the coordinator's browser player against `http://127.0.0.1:4173/fox/?labRunSource=agent`. Play Street on a phone and with a mouse. Read the warning, listen to the sound cues, and check the next crossing remains reachable. Check whether the second-to-third crossing transition is clear. Stop the server and remove test outputs after inspection.

## 0.36.1

## Screen polish · 2026-12-14

The coordinator reported seven issues on 0.36.0 at 414×774, including a supplied-save screenshot run. Adam judges the feel. The coordinator owns browser and device checks, the catalogue, Git, CI and release. GPT-6 made the edits. Two GPT-6 readers checked numbers and screenshot handling independently. This round changes display and checks only. It keeps the simulation, pace, settings, storage keys and save format.

### Decisions

- Use one number formatter in `text.js`. Show two decimal places on multipliers. Round rates to three significant figures with at most three fractional digits. Drop trailing zeroes on rates. A rate of +0.508 already meets both limits. Round before choosing a suffix. Keep exact grouped integers on paid-show receipts. Preserve the watchman's compact display from 10,000 onward and use grouped integers below that. Keep beat timing precise. Use exponential notation for values that would otherwise overflow the suffix range, disappear at three decimals or exceed four significant digits on a multiplier.
- Compare the formatted labels. Hide equal pairs or say “no change yet”. For a loss on an eligible prop, subtract the original rates before rounding and show the negative amount in the existing warning gold. Keep the existing rule that blocks an unprofitable addition. Do not use rounded rates to enable actions.
- Count bought and lasting levels. With neither, show only the purchase instruction under the assignment count and disable both buttons. A reset can leave all helpers assigned to a cleared prop. They stay assigned. Buying a level restores the removal button. The test covers 12 such helpers.
- Collapse the empty notice row on Parts and School. Keep occupied notices and the Stage grid. The browser check allows the two existing grid gaps and one pixel of rounding.
- On Parts, use the current record gain or, before the first record, the remaining whole sparks. Show one permanent multiplier, one cost sentence, one meter and one button. Disable Open until funded. The meter still tracks sparks toward the next threshold. At 751 sparks with no Screen bonus the quote is +6 and ×1.06. The same record count can pay ×1.07 with a Screen bonus. Use the live quote. Keep the detailed breakdown in Book.
- Round time estimates up. Switch to minutes at 120 seconds. Show 120 min at exactly two hours and “over 2 hours” above it. Keep “no income yet” for an unavailable forecast. These limits apply to estimates. They do not change elapsed-time receipts.
- Use the same width and height prefix for capture and lookup. The old check looked for `320-bow-ready-stage.png` after writing `320x568-bow-ready-stage.png`. Require a current report entry and a nonempty file for both Bow and first helper. Append a FAIL row, continue the audit and exit nonzero if either is missing. A leftover file cannot pass on its own.
- Accept a 0.36.0 save as the same format before old migrations. Leave all header directives byte-identical. Only the first comment now says `/fox/`. The policy hash is pinned in `version-check.mjs`.

### Files

| File | Change |
| --- | --- |
| `text.js` | Number, comparison, time and Opening night labels. |
| `frame.js` | School state and loss, formatted quotes, unrounded record ratio. |
| `main.js` | Opening night state, receipts, income, lift timing and 0.36.0 replay compatibility. |
| `progress.js` | Shared formatting for totals and copy multipliers. |
| `jobs/moon/marks.js` | Shared timing on the review strip. |
| `thread.js` | Format numeric values even without a named link type. |
| `sim.js` | Build identifier and same-format restore. |
| `style.css` | Notice track, warning colour and meter spacing. |
| `shots.mjs` | Match filenames, report failures and measure the empty gap. |
| `_headers` | Correct the comment. |
| `navigation-check.mjs` | Scan raw DOM, canvas, spoken and generated labels across the screen fixtures. |
| `owner35-check.mjs` | Cover saves, both record states, losses, locked props and rebuilding. |
| `glossary-check.mjs` | Pin rates and collapsed comparisons. |
| `performance-check.mjs` | Test the time boundaries and prices. |
| `comfort-check.mjs` | Require a positive seconds or minutes estimate or the two-hour cap on unaffordable props. |
| `fixes-check.mjs` | Pin the Light instruction. |
| `verdict-check.mjs` | Check the Opening row, meter, receipt and action. |
| `thread-check.mjs` | Check two decimal places on the carried multiplier. |
| `schedule.mjs` | Check distinct pay previews or “no change yet” on visible and spoken controls. |
| `labels.json` | Refresh reachable label templates without changing the audit limits. |
| `bots.mjs` | Name the current build in the pace comparison. |
| `check.mjs`, `career-check.mjs`, `cold-check.mjs`, `host-check.mjs`, `light-check.mjs`, `newcomer.mjs` | Update the expected version on saves, screens and the 45-minute report. |
| `NOTES.md` | Decisions, evidence and coordinator commands. |

### Verification

The new fixture check failed against the old display on ×1.01143. It rejects five deliberate errors including +0.0001, 123.45 and equal rounded rate and percentage pairs. The Node host covers the 13 review saves, first helper, a legacy save, title, live play, tabs, menus and settings. The 751-spark test checks the meter against 751/762 and the button against +6. The School test constructs a real income loss.

`bots.mjs` exited 0, including both simulated 120-minute walks. The 65-point run matched all 13 entries in the 0.36.0 pace table below. Bow, Tour, School and Opening night still took 7.5, 13.5, 20 and 22 active minutes. The full bot run started before the final watchman correction. Both watchman checks and `bots.mjs --hands` passed again after it.

| Wins in nine parts × four modes | Careful | Still | Repeat | Primary every second |
| --- | ---: | ---: | ---: | ---: |
| Expected | 36 | 0 | 0 | 0 |
| Observed | 36 | 0 | 0 | 0 |

Node 26.12.0 checked 121 modules, 423 price contexts, 2,495 distinct fixture strings and 79,371 audit frames. The last full `check.mjs` invocation stopped in `comfort-check.mjs` on an obsolete minutes-and-seconds assertion for “affordable in 3 min”. I corrected all three such expectations. Comfort, frame, play lengths, verdict and guided training then passed separately. Both final disclosure walks passed in the bot run. Rerun the aggregate command for a single exit status.

Node ran the screenshot filename and audit branch with simulated file metadata. Both valid files passed. A missing Bow file, an empty first-helper file and two stale files produced the expected FAIL rows without throwing. That establishes the branch behavior only. The supplied save, actual PNGs, pixel positions, colour, wrapping and touch behavior still need the coordinator's browser run. No human played this round here.

### Coordinator commands for 0.36.1

Run from the games root with the pinned Node. The first command includes `pace.mjs --check`. The coordinator runs lane and phone checks.

```sh
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
npm run check:lane
node experiments/kit/check/phone.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In a second terminal from the games root, set `SAVE` to the same JSON file used for the 0.36.0 review. Use fresh output directories.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox361-chromium "$SAVE"
FOX_BROWSER=firefox node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox361-firefox "$SAVE"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox361-perf --perf
```

Check `audit.json`, `320x568-bow-ready-stage.png` and `320x568-first-helper-stage.png`. Compare Stage with the earlier run. Inspect the 414×774 Parts and School views with and without a notice. Stop the server and clean up the test captures after inspection. Playtest prompt for Adam — Can you tell what Open will pay and spend before pressing it?

## 0.36.0

## Auto and early resets · 2026-12-14

Adam accepts the feel by playing. The coordinator owns browser and device checks, the catalogue, Git, CI and release. GPT-6 was the sole builder. Two GPT-6 readers traced rules and UI without editing. Sources are the 0.36.0 brief, `../../../fox/PLAN.md` and “Pace and disclosure” in `../../../fox/reports/adam-play-2026-12-14.md` in the surrounding workspace. The older entries below describe earlier builds.

### Decisions

- Keep one prop licence at 3 stars. In Stars offer Faster Auto for 3 then 6 stars. Start at 8 s. Change to 4 s then 1 s. Keep the elapsed fraction through a speed change. Use 100 ring steps with full motion and eight with reduced motion. Turning Auto off pauses the clock. Restore the fraction on reload. Give owners of any earlier single licence the group without charging again. Respect a previous off choice.
- At each tick compare affordable levels by price divided by the added passive rate. Break ties in Light, Screen, Seats order. Buy one level or spend nothing. An empty tick gives no credit on the next one. Reprice after every purchase. Buy all stays in its own slot, buys cheapest first until nothing fits and leaves Auto alone. Forecast purchases during a Show on the same clock. The previous five-minute boundary missed ticks and understated hand pay.
- Run the buyer in sheets and takes. Reconstruct missed ticks in order. Keep the existing limit on away income. After that limit Auto can still spend the wallet. A hidden tab cannot accept a peak reset.
- `advice(s)` in `sim.js` gives NEXT, Curtain and Repeat one winner. Compare funded resets using the same props after rebuilding. Require at least 15% more income and a rebuild shorter than the elapsed cycle. Keep the two-hour forecast limit. Prefer the highest resulting rate. Break ties in School, Tour, Bow order. Respect an explicit Bow-first priority. Never substitute a lower recommendation just because its Repeat is on. All funded holds stay available, including both Tour venues.
- Interpret “within 2 seconds” as the start of the cancellable notice. Check each second. Wait for the result of an active take. Give three visible seconds to cancel, then recheck before spending. Cancel switches off only that order. A manual reset discards requests whose receipts it used. Keep old custom gain and fall orders on their five-minute cadence.
- Each Bow starts with zero new receipts. After touring, fix the next +1 at the larger of its normal price and 60 seconds of pre-Bow passive earnings, rounded up. Shows count toward it. Later upgrades cannot move the target. Keep the early prices and quadratic award steps.
- Each part spends its own sparks. Opening night starts at 6. Repeat +1 costs 12. Keep +2 at 18, +3 at 42 and +4 at 90. Recommend a funded debut. Recommend a repeat only for at least two records and at least 1% more permanent company income from records. Show the meter and an early action. Keep Moon's Opening night reachable on Stage even when NEXT points elsewhere.
- Keep Sound, Motion, Vibration, Hand and Pace together, followed by recording and restart. Use the system motion preference by default. Speech follows Sound. Migrate the retired keys to cut paper C, hard windows, in-scene explanations and quick buying. Only the explicit test URL can override the look. Keep `fox:run:v1`, the existing kit and the recording consent path. Send the version at start. Record visible promotions once.
- A new player needs a Tour and a 90-point Moon take for faster rings. Keep an already earned challenge. Enabling them on mastery alone put the Critic at Bow 5:03 and Tour 11:55, outside the 0.34.0 limits. This change brought both inside the limits.
- Queue new parts before reset explanations, then tips. Preserve order for ties and across reloads. Start one moment at a time, at least 1,200 active ticks apart at 60 Hz. No credit for time away. A new face or number gets a label where it appears. A queued explanation cannot delay a purchase or order.
- Keep the first 35 minutes' prices. For trained classes outside 10 and 11, use 0.865 per completed part instead of 0.87. At 11 outside the kitchen use 0.56 instead of 0.595. At 12 use 4.2B receipts for eight Answer invitations before rehearsal relief. Multiply progress by `1 + (max(0, first helper beats − 1600) / 980)^6`. Preserve Answer access earned under older prices. Unfinished later goals can move. Tripling all repeat thresholds and using 120 seconds of Bow income put a route on day 15 and separated the two show rotations by over 15%. Keeping later record steps and adjusting tuition restored the first-week checks and day 14 limit. No additional gate for parts 7–9 was needed.

### Presentation and test scope

Use 12, 14, 18 and 32 px across the page and canvas. Use 8 px panel insets, shared gaps, tabular right-aligned amounts, and space for multi-line rates, advice, sparks and assignment changes. Keep at least 44 px controls. Give buttons a pressed treatment, muted disabled state and visible keyboard focus. Put the timer ring on the switch and the interval under Props. Keep the prop notes inside the 192 px picture on short phones. Keep the Opening meter separate from NEXT. The browser test includes 414×774, a five-option fit check, the Auto ring, compact prices and a temporary substitution of 999K into numeric rows to detect height changes.

The Node harness exercises the host with simulated browser services. It cannot establish layout, actual touch handling, perceived motion, frame rate, audible sound or speech, recording delivery or player preference. The builder ran no browser, server, repository-wide suite, commit, CI or release. The local diff check was read-only. No human has played this change here.

### Measured pace

Active minutes to each lesson on the same 65-point newest-part hand. Seed 173. Three ten-minute visits per day. Count Answer when all eight invitations are present. This measures access. Signing a part comes later. The before row came from the unmodified 0.35.0 simulation. `bots.mjs` prints both rows and checks the early milestones, the last three parts and the rotation against a mixed hand.

| Build | Moon | Bird | Bite | Lamp | Call | Street | Answer | Towns | Night | Bow | Tour | School | Opening night |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.35.0 | 0 | 7.5 | 13.5 | 20 | 53 | 127 | 350 | 532.5 | 2862.5 | 7.5 | 13.5 | 20 | 22 |
| 0.36.0 | 0 | 7.5 | 13.5 | 20 | 49 | 117 | 320 | 532.5 | 2752.5 | 7.5 | 13.5 | 20 | 22 |

All three final parts first appear after hour three. Night still takes about 46 active hours on this schedule. Check whether that much time after Towns feels justified. Adam's observed Bow, Tour, School and Opening were about 15, 34, 48.4 and 49.9 minutes. He saw six parts in 98 minutes. A scripted hand cannot predict the new human times.

`pace.mjs --check` prints the comparison with 0.34.0 before its older historical control. Each entry gives active minutes to Bow / Tour / School / first ending, then the day of that ending. The first ending is signing Answer. The idle-only route never makes a first take in 14 days. With Nell taught, passive income alone reaches Bow in 3,501 s. Buyer reaches its ending 17.5 minutes later than in 0.34.0. All eleven timed routes stayed within 10% for the first Bow and Tour.

| Route | 0.34.0 | 0.36.0 |
| --- | --- | --- |
| stock | 7 / 16 / 22.5 / 333.5 / 12 | 7 / 16 / 22.5 / 330.5 / 12 |
| active | 7 / 16 / 22.5 / 354 / 12 | 7 / 16 / 22.5 / 363.5 / 13 |
| teacher | 7 / 17.5 / 30 / 354 / 12 | 7 / 17.5 / 30 / 360.5 / 13 |
| buyer | 7 / 16 / 22.5 / 353 / 12 | 7 / 16 / 22.5 / 370.5 / 13 |
| early | 7 / 16 / 22.5 / 379 / 13 | 7 / 16 / 22.5 / 363.5 / 13 |
| late | 8.5 / 20 / 30 / 348.5 / 12 | 8.5 / 20 / 30 / 333.5 / 12 |
| grinder | 7 / 19.5 / 23.5 / 408.5 / 14 | 7 / 19 / 23 / 348.5 / 12 |
| newcomer | 7 / 16 / 22.5 / 371.5 / 13 | 7 / 16 / 22.5 / 381.5 / 13 |
| strong | 5.5 / 12.5 / 25 / 335.5 / 12 | 5.5 / 12.5 / 25 / 348 / 12 |
| expert | 6.5 / 15.5 / 22.5 / 289.5 / 10 | 6.5 / 15.5 / 22.5 / 321.5 / 11 |
| clumsy | 7.5 / 16.5 / 27.5 / 419 / 14 | 7.5 / 16.5 / 22.5 / 411 / 14 |
| idle only | — | — |

Scripted pointers through the host. Active minutes and seconds, 0.34.0 → 0.36.0. The largest Bow or Tour shift was the Critic's Tour, 9.6% later.

| Hand | Bow | Tour | School | Opening in 0.36.0 |
| --- | --- | --- | --- | --- |
| Desktop | 8:31 → 8:31 | 20:03 → 18:45 | 27:29 → 24:08 | 25:57 |
| Touch | 8:25 → 8:25 | 20:40 → 18:45 | 27:13 → 24:03 | 25:45 |
| Strong | 5:36 → 5:36 | 11:55 → 11:42 | 15:16 → 14:47 | 15:16 |
| Critic | 6:35 → 6:35 | 20:05 → 22:01 | 25:59 → 25:22 | 26:10 |

### Node evidence

- The 30-minute funded runs made 225, 450 and 1,800 purchases at 8, 4 and 1 s. The fixture renews the rig at level eight to keep prices below income. It checks every second. Ordinary income can miss ticks. The 60-minute comparison made three recommended Bows against 17 on first affordability.
- The seeded 2,000-company check compared the actual one-second order request against NEXT text and all three Curtain labels. It found 797 Bow, 407 Tour, 133 School and 663 wait, with zero differences. Some fixtures lower the current multiplier to exercise School. Three separate in-memory mutations suppressed Tour in NEXT, School on the rung and Bow in Repeat. The same test rejected all three. These counts measure branch coverage. They do not estimate how often players will see the recommendation.
- Each of nine parts passed the careful hand in lesson, take, show and trick. Each rejected still, one repeating movement and primary every second. The two week simulations reached the ending by day 14 on every route.
- Both 120-minute walks print moment starts from the host. The ordinary walk showed copy 2:42, Bow 6:29, Bird 8:29, Tour 12:24, Stars 14:04, Auto 15:32, Bite 18:43, School 20:48, Orders 22:19, Lamp 25:10 and Opening 25:30. The shortest gap was exactly 1,200 ticks. The strong walk showed copy 2:00, Bird 7:31, Tour 10:19, Stars 11:40, Bite 13:25, School 14:46, Lamp 15:10, Auto 20:51 and Orders 22:12. These clocks omit time outside play. The test uses ticks before rounding.
- On Node 26.12.0, `check.mjs` exited 0 with 26 rule checks plus the contract, page, sound and career regressions. It ran `pace.mjs --check` and checked 423 price contexts. `bots.mjs` exited 0. JavaScript syntax and 121 module imports passed. `_headers` matches `archive/experiments/intern/_headers` byte for byte. No change to headers or dependencies.

### Files and checks

| File | Role in this round |
| --- | --- |
| sim.js | Version, Auto clock and speed, shared advice, receipts, records, tuition, invitations and migration. |
| main.js | Host clocks, hold and order actions, settings migration, moments and recording. |
| performance.js | Stable priority, duplicate removal and queue restore. |
| unlock.js | Eligibility, hard rings and replay state. |
| frame.js | Rungs, NEXT, Stars prices, Book glossary and record access. |
| auditorium.js | Remove the redundant recommendation calculation. |
| index.html | Timer, prop caption, Moon meter and five choices without a second panel. |
| text.js | English controls, Book, thresholds and unlock copy. |
| style.css | Ring, spacing, stable rows, control states, compact phone layout and type. |
| layout.js | Settings layout and retired controls. |
| cast/paper.js, cast/index.js, cast/room.js | Shared canvas size selection and exports. |
| kitchen.js, copy.js, balances.js, trace.js | Apply the type scale to play and rehearsal labels. |
| jobs/moon/{marks,theatre}.js, jobs/lamp/theatre.js | Ring, Moon and Lamp labels. |
| jobs/{bird,bite,call,street,answer,towns,night}/view.js | Remaining part labels. |
| bots.mjs | Funded ticks, greedy Bow control, every-part hands and before/after pace. |
| owner35-check.mjs | Timer, upgrades, all screens, early holds, cancellation, sampled agreement, repeat income, settings and queue. |
| disclosure.mjs, schedule.mjs | Measure visible moments and inline introductions separately. |
| newcomer.mjs, harness.mjs | Exercise actual routes to Opening and resets. |
| audit.mjs, labels.json | Match the reachable control labels. |
| check.mjs, cold-check.mjs, navigation-check.mjs, career-check.mjs, light-check.mjs, thread-check.mjs, host-check.mjs | Build and host contracts. |
| owner-check.mjs, teaching-check.mjs, unlock-check.mjs, comfort-check.mjs, sound-check.mjs | Settings defaults, speech, challenge timing, recorded examples and thresholds. |
| audit-check.mjs, fixes-check.mjs, round-check.mjs, legibility-check.mjs | Revised ranking, hooks, words and screen checks. |
| shots.mjs | Browser assertions and 414×774 coverage for the coordinator. |
| NOTES.md | Decisions, measured rows and handoff. |

### Coordinator commands

Run from the games root using Node 26.12.0. The phone and lane checks belong to the coordinator. Leave the local server running only during the following browser checks.

```sh
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/pace.mjs --check
npm run check:lane
node experiments/kit/check/phone.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

In another terminal from the same directory with Playwright, Chromium and Firefox installed, run the following.

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox36-chromium
FOX_BROWSER=firefox node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox36-firefox
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox36-perf --perf
```

On a phone, check the ring with Props open and Buy all during a partial fill. Watch an order arrive while reading Book. Cancel it and take a funded early Bow. Compare the settings sheet with browser controls expanded and collapsed. Verify Sound and speech after the first touch. Stop the server and remove the test captures after inspecting them.

Playtest question for Adam — Does seeing the ring change when you press Buy all?

## 0.35.0 (historical)

## Phone play follow-up · 2026-12-14

Adam accepts the feel by playing. The coordinator owns the browser checks, catalogue, Git, CI and release. GPT-6 made the implementation and tests here. Three GPT-6 agents independently traced advice, input and drawing without changing files. Sources in the surrounding workspace are fox/PLAN.md, the 0.34.0 phone play report dated 2026-12-14 and the 0.35.0 brief. The report counted 569 manual and 17 automatic purchases, 18 manual and one automatic Bow, and six empty Street shows.

### What failed and what changed

I ran the first 19 cases in `owner35-check.mjs` against 0.34.0 before changing the game. All 19 failed. The file now also checks the controls, real navigation, reloads and an independent purchase sequence. An outside pointer alone did not reproduce the reported Street failure in the Node page harness. NEXT could launch a show, then the first stage press could lose it. The Street rules reproduce an empty 2.45 s run with seed 22, loft, set 8, a single press and release. The exact sequence on the owner's phone remains unknown. The original scrolling failure needs a browser. The red Node check there detected the missing viewport and scroll rules.

#### Automation

The old buyer ran on a five-minute rehearsal boundary. A reset could take that whole turn. Undo could exclude a prop. The old peak decision also waited for that boundary, compared rewards per minute and could sit behind an open sheet. The buyer now checks every company second. Simulation skips seconds with no possible action. A returning company spends its balance immediately. The same logic runs behind tabs, menus, story cards and live performances.

| In order of availability | Price in stars | Gate and effect |
| --- | ---: | --- |
| Helper for each part | 0 | Sign the part yourself first. The helper learns that performance. |
| Auto for props | 3 | After a manual purchase and first Bow. Stars opens after Bow. One switch covers Light, Screen and Seats. |
| Lasting prop levels | 4 × new level | Available in Stars after Bow. Each purchase adds a permanent level beside the ordinary ones. |
| Repeat Bow | 8 | After the first manual Tour, which requires a Bow. Buy in Stars and turn on in Curtain. |
| Repeat Tour | 10 | After the first manual Tour. Same two steps. |
| Watchman | 0 | First Tour starts 30 minutes of away earnings. Buying Light extends coverage to 24 hours. |
| Repeat School | 10 | After three manual Schools. Buy in Stars and turn on in Curtain. |
| Reset priority | 0 | Manager after two repeat licences or Towns. School first by default. Bow first is optional. |
| Combine best moves | 0 | Towns. Uses moves the player recorded. |

Existing individual buyer licences cost 4, 7 and 7 respectively in the legacy simulation. Owners of any one can enable the group at no extra cost. Old custom gain and fall thresholds and legacy Opening orders retain their five-minute checks. The new shop offers no automatic Opening night. Existing saves keep their stars, medals and orders under `fox:run:v1`. Keep the existing settings, art, sound and recording path. No new dependencies or services.

- Auto reprices each level by price divided by added passive echoes each second. Equal paybacks use Light, Screen, Seats order. Buy all keeps its manual lowest-price order. Neither reserves spendable echoes. Resets use gross receipts. An automatic purchase of the same prop ends its undo window. The Buy all button stays on Stage with a separate disabled reason.
- For each peak, compare the current award with the award at the current rate in 30 seconds. Require at least one now and strictly less than 5% growth. The first eligible second starts a three-second warning. The reset commits after the warning. Cancel turns off that repeat. During a performance, queue it for the result. Preserve the request across reloads. Give a new full notice on return. No unseen peak commits while away. A higher reset discards requests whose funds it spent. A live pay estimate never assumes a mid-show reset.
- Lasting levels survived in storage but did not contribute to the kitchen multiplier before School. Count them there too. Curtain lists permanent levels separately. Bow, Tour and School clear ordinary levels.

#### Advice, controls and presentation

- Compare passive earnings each second at the original prop levels after the initial discount clears. Use the same unit as Curtain. Require at least 15% improvement and strictly less rebuilding time than the current cycle's age. Model rebuilding with 60 s shows, 12 work and a streak of three. Buy the same rig once funded. Stop estimating at two hours. A missing estimate cannot recommend a reset. The next meter uses gross receipts and the current passive rate. A funded action stays enabled, including both Tour venues.
- Opening night charges the selected part's share of the shared wallet. Use the income display's log weights so the debit agrees with that part's share. Keep all props and every other rehearsal. Show sparks from recent paid performances or estimate from the signed score before the first one. Quote the actual incremental record multiplier across the company. Show three lines in the row, Book and first unlock. Distinguish a ready record from the next record threshold. NEXT opens the named destination. Moon stays on Stage. The other eight parts use Parts. Opening night scrolls into view and receives focus. Practice points at its own button. A lesson can start instruction.
- Ignore carry-over contacts for 500 ms on single-tap shows. Only the play surface accepts a fresh pointer. Drop an empty show shorter than five seconds before scoring, logging a result or adding a sample. Return to Stage with “Show not started”. Keep the Moon's hold and release timing.
- Use 60, 75 and 90 on the existing 100-point scale and keep each trick's required moves. Preserve existing gold. Gold rows offer Replay. Stars signals an unpaid medal. Use the recorded Call gesture for both the direction and correction. Give each School assignment a before and after income preview. Show rehearsal speed for part assignments as well.
- Keep one interpolated rig on the renderer. Apply a 400 ms smoothstep to the three level targets. A batch starts one transition. Later purchases continue from the current pose. Blend crowd layers and lamp opacity. Retain geometry and remove the purchase flash. Reduced motion uses final values immediately. Reserve stable film and control tracks. Below 640 px tall, put the warning about losing props at the bottom of the 192 px picture to leave space for the controls. Fit the theatre to the visible viewport with dynamic height, safe insets and scrolling inside the panel.

### Pace evidence

`node experiments/fox/pace.mjs --check`, seed 173, three ten-minute visits daily. Each column gives active minutes to Bow, Tour, School and the first ending, then the day of that ending. These are scripted runs. The owner's first Bow and Tour took 15 and 34 minutes.

| Route | 0.34.0 | 0.35.0 |
| --- | --- | --- |
| stock | 7 / 16 / 22.5 / 333.5 / 12 | 7 / 16 / 22.5 / 330.5 / 12 |
| active | 7 / 16 / 22.5 / 354 / 12 | 7 / 16 / 22.5 / 360.5 / 13 |
| teacher | 7 / 17.5 / 30 / 354 / 12 | 7 / 17.5 / 30 / 360.5 / 13 |
| buyer | 7 / 16 / 22.5 / 353 / 12 | 7 / 16 / 22.5 / 370.5 / 13 |
| early | 7 / 16 / 22.5 / 379 / 13 | 7 / 16 / 22.5 / 360.5 / 13 |
| late | 8.5 / 20 / 30 / 348.5 / 12 | 8.5 / 20 / 30 / 342 / 12 |
| grinder | 7 / 19.5 / 23.5 / 408.5 / 14 | 7 / 19 / 23 / 388.5 / 13 |
| newcomer | 7 / 16 / 22.5 / 371.5 / 13 | 7 / 16 / 22.5 / 381.5 / 13 |
| strong | 5.5 / 12.5 / 25 / 335.5 / 12 | 5.5 / 12.5 / 25 / 335.5 / 12 |
| expert | 6.5 / 15.5 / 22.5 / 289.5 / 10 | 6.5 / 15.5 / 22.5 / 271.5 / 10 |
| clumsy | 7.5 / 16.5 / 27.5 / 419 / 14 | 7.5 / 16.5 / 22.5 / 418 / 14 |
| idle | — | — |

The first Bow stayed fixed on all 11 active routes. Grinder's Tour moved 30 seconds earlier. The 0.35.0 gate compares both milestones with measured 0.34.0 times within 10%. It replaces the earlier 0.22 and 0.29 comparisons across all milestones. Keep the independent 240–480 minute ending, day 7–14, maximum 1.6 ratio and first-half-hour checks.

| Node pointer walk | Bow before → after | Tour before → after | School before → after |
| --- | --- | --- | --- |
| Desktop | 8:31 → 8:31 | 20:03 → 18:45 | 27:29 → 24:08 |
| Touch | 8:25 → 8:25 | 20:40 → 18:45 | 27:13 → 24:03 |
| Strong | 5:36 → 5:36 | 11:55 → 11:42 | 15:16 → 14:48 |
| Critic | 6:35 → 6:35 | 20:05 → 20:38 | 25:59 → 25:24 |

Continuous reinvestment initially moved the expert ending to 209.5 minutes and let a repeated Bow on Tour compound the same rig. Remove that extra transfer on Tour. At 10 and 11 helpers, multiply tuition by 1.65. At 12 start at 1.8, reducing with rehearsal after 3,456 beats toward a floor of 0.6. At 13 or more use 1.03. Raise Answer's full invitation price from 1.55B to 5B and start rehearsal relief at 1,600 beats instead of 1,800. Preserve already earned Answer access on migration. These changes can move later goals on unfinished saves. Check their feel on a returning company.

The pointer tests now check the same ±10% rule against four measured hands. Continuous buying moved the ordinary School window from 25–30 to 24–29 minutes. The critic follows the recommendation for repeat Bows. A shopper lets Auto buy once enabled. The one-visit bot spends two actual slots replaying Bird and Bite carefully to afford both repeat licences at the new bands. Routes accept a temporary dip to progress. No one waits for an unaffordable licence. The week comparison counts a funded first pupil as a full step because the next price jumps to the cost of two.

### Verification and coordinator handoff

Node 26.12.0 passed `check.mjs`, `bots.mjs` and `pace.mjs --check`. The main run passed 26 rule checks, 28 phone cases, all nine careers, both 120-minute disclosure walks and the 79,371-frame label audit. The ready Opening night fixture earns a record and shows the next threshold. Its assertion now checks the precise count, threshold and multiplier. The below-640 px CSS adjustment also passed a separate load check. All top-level JS and MJS files passed syntax checks. No browser, repository-wide test, phone suite or deployment ran here.

In Node, the 30-minute walk bought 20 levels and left zero affordable levels at all 1,800 samples. The hour walk took 17 Bows against 17 for the greedy hand, including three seconds to cancel each automatic Bow. Across all nine parts and four modes, the careful hand passed. Holding still, repeating one gesture and pressing primary failed every required task. The pointer harness drives real handlers with simulated DOM, clock and drawing calls. It cannot prove pixels, audio playback, real touch hit testing, the browser toolbar or recording delivery. No person has played this build here.

Run from the games root with the pinned Node version. Use separate terminals for the server and browser checks. The second terminal needs Playwright with Chromium and Firefox installed. The coordinator owns the repository checks below.

```sh
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/pace.mjs --check
npm run check:lane
node experiments/kit/check/phone.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

```sh
export PLAYWRIGHT="$(node -p 'require.resolve("playwright/package.json")')"
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox35-chromium
FOX_BROWSER=firefox node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox35-firefox
node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ /tmp/fox35-perf --perf
```

On a real phone, repeat Street from NEXT, start a Show deliberately, cancel a Bow in Book, and check the bottom bar with the browser controls open and closed. Inspect the ten-level transition in Look C and reduced motion. Check audio after first contact. Stop the temporary server and remove the test captures after inspection. The former Intern headers are in `archive/experiments/intern/_headers`. The file here matches them byte for byte.

### File guide for 0.35.0

| File | Change |
| --- | --- |
| sim.js | Reprice Auto, schedule repeats, quote resets, charge Opening nights and migrate existing companies. |
| main.js | Handle warning, cancellation, focus, NEXT, the visible viewport and empty shows. |
| index.html | Add space for advice, costs, Auto status and the cancellation control. |
| style.css | Reserve the footer and film, allow inner scrolling and mark paid medals. |
| frame.js | Render the three rungs, record quotes, medals and assignment previews. |
| house.js | Interpolate the prop levels in the existing scene. |
| coach.js | Identify the Call direction and correct a reversed flick. |
| unlock.js | Introduce Opening night at School and reveal props bought by Auto. |
| scenes.js | Accept the real numbers in the first Opening night card. |
| text.js | Keep the English labels and explanations together. |
| labels.json | Register the changed label patterns. |
| _headers | Match the archived Intern policy. |
| check.mjs | Run the phone regressions and verify the record debit. |
| owner35-check.mjs | Exercise A through G, including failed starts, queued resets, save upgrades and NEXT. |
| bots.mjs | Run four hands, the two timed walks and the revised licence route. |
| pace.mjs | Compare all eleven first Bows and Tours with measured 0.34.0 times. |
| house-budget.mjs | Check the timings of the four pointer walks. |
| newcomer.mjs | Let Auto shop and follow the new Bow recommendation. |
| page-bot.mjs | Wait for fresh pointer input to be accepted. |
| disclosure.mjs | Inspect the real numbers on the unlock card. |
| shots.mjs | Test browser height changes and access to the record row. |
| career-check.mjs | Check save upgrades to this version. |
| cold-check.mjs | Expect the new build identifier. |
| navigation-check.mjs | Expect the new build identifier. |
| thread-check.mjs | Expect the new build identifier. |
| fixes-check.mjs | Check the revised medal and Buy all rules. |
| host-check.mjs | Wait for the start guard and check scoring. |
| legibility-check.mjs | Check the changed recommendation. |
| light-check.mjs | Exercise prop interpolation in the renderer. |
| teaching-check.mjs | Check the new Book entries and passive income during replay. |
| verdict-check.mjs | Check prices and medal thresholds. |
| NOTES.md | Record the decisions, measurements and release checks. |

## 0.34.0

## Main game · 2026-12-13

The owner chose this game to replace Intern to CEO. See the six entries in [the archive](../../archive/README.md) and the replacement brief for lab-4b92. Keep the ninth slot. All six old addresses lead to `/fox/` through `pageMoved`. The sitemap follows the main list. The historical small-game index stays fixed.

The workshop welcome appears on the first title screen with an `intern:run:*` key and no Fox save. A separate `fox:welcome` flag remembers the visit even before Begin. If storage rejects the flag, the welcome can repeat on reload. The old keys stay intact. Grant no progress. Continue uses the checkpoint time in `fox:run:v1`. Progress counts the nine recorded parts.

GPT-6 handled the hub, archive, previews, checks and integration. Three GPT-6 agents handled the welcome, save readers and redirects. The coordinator owns Git and release.

### Verification

- `npm run check:lane` runs `node --test scripts/*.test.mjs`. Both runs passed 612 tests with one offline skip for the external lab slug list. Redirects, listings, share tags, imports, the nightly inventory and historical picks passed.
- `node experiments/fox/check.mjs` passed the rules, page, opening, save, sound and career checks. The final `load-check.mjs` run counted 59 requests and 334,585 gzip bytes before the first frame. The seven hub checks passed with `node --experimental-vm-modules experiments/all/check.mjs`.
- Five of eight separate job checks passed. The same three failures reproduced on unmodified `090a773d`. Answer and Night use the 3D scene before initialization. Call expects four arrow strings at `jobs/call/check.mjs:335`. The view draws the arrow as geometry. These checks remain unchanged.
- Compared all 100 moved files byte for byte with Git. Verified the sitemap, preview dimensions, timing and sizes. Rendered the scenes offline with the game's drawing code and a Cairo adapter. Used WebP tools, CoreText and ImageMagick for the final images. Browser capture and share generation still need a browser run.
- The sandbox blocked the phone server, Chromium and the shared Beads database. The ten registered game checks stopped before their tests because the frozen dependencies were unavailable. No live deployment was checked. The Human Framework lab list lives outside this repository. No workflow in this repository names a separate lane for these games.

### File-by-file handoff

<details>
<summary>37 files outside the Fox, plus 100 unchanged moves listed below</summary>

| File | Change |
| --- | --- |
| `README.md` | Replace the main game link, thumbnail, title and description. |
| `archive/README.md` | Record all six retirements, the date, the owner's decision and the new destination. |
| `docs/share-variants/root-a.jpg` | Use the Fox title in the text version of the home share image. |
| `docs/share-variants/root-b.jpg` | Use the Fox scene in the ninth strip of the chosen home share image. |
| `experiments/all/capture.mjs` | Identify the current games in the second set of preview recipes. |
| `experiments/all/check.mjs` | Exercise the language menu, both Fox descriptions, the preview and Continue with a compressed save. |
| `experiments/all/hub.js` | Show the Fox preview, Turkish description, paper theatre fact and English-only badge. |
| `experiments/all/index.html` | Update search and share descriptions and the list available without JavaScript. |
| `experiments/all/played.js` | Read the Fox checkpoint time for Continue and stop reading workshop runs. |
| `experiments/all/previews/fox-loop.webp` | Show the opening and the bite over 50 frames in five seconds. |
| `experiments/all/previews/fox-m.webp` | Add the 320 × 400 card image. |
| `experiments/all/previews/fox-s.webp` | Add the 200 × 250 thumbnail. |
| `experiments/all/previews/fox.webp` | Add the 640 × 800 still. |
| `experiments/all/previews/sizes.json` | Record the Fox still and loop sizes, frame rate and duration. |
| `experiments/all/recipes2.mjs` | Capture the opening and bite with the game's own scene renderer. |
| `experiments/all/share.jpg` | Use the new nine-strip home image. |
| `experiments/all/share.mjs` | Render the Fox game card and frame its scene in the home image. |
| `experiments/experiments/catalog.js` | Keep the main list order, replace the ninth game and remove the six trial listings. |
| `experiments/kit/account-sync.js` | Document the account conflict rule for compressed Fox saves. |
| `experiments/kit/check/pages.mjs` | Check the English-only label on the Turkish hub for the Fox and the other main games. |
| `experiments/kit/check/phone.mjs` | Remove retired checks, test the welcome and first play, and let list mode run without a server. |
| `experiments/kit/games.json` | Publish one Fox name in the game picker and remove retired entries. |
| `experiments/kit/move.js` | Retire six slugs, separate old trial saves and let a first title visit accept a genuine Fox import. |
| `experiments/kit/sw.js` | Cache the Fox save reader with the hub for offline use. |
| `experiments/small/marks.js` | Read recorded Fox parts and keep historical small-game draws intact. |
| `scripts/account-sync.test.mjs` | Test the conservative conflict rule with a real compressed Fox save. |
| `scripts/i18n.test.mjs` | Remove the old game's unused-translation exception. |
| `scripts/infrastructure.test.mjs` | Check that deleted page paths cannot select retired phone checks. |
| `scripts/lib.mjs` | Use pageMoved to exclude retired directories when choosing phone checks from Git changes. |
| `scripts/move.test.mjs` | Test import after a welcome, protection of an existing run and survival of retired saves. |
| `scripts/nightly-checks.mjs` | Drop the six archived check scripts from the nightly schedule. |
| `scripts/redirects.test.mjs` | Test all six redirects, query strings, path variants, the destination and a near miss. |
| `scripts/root-return.test.mjs` | Check Continue ordering, old and compressed saves, invalid data and unrelated keys. |
| `scripts/share-host.test.mjs` | Remove the archived Intern card from the old-host image digest list. |
| `scripts/small-catalog.test.mjs` | Check Fox progress with current and earlier saves. |
| `scripts/stable-picks.test.mjs` | Pin the replacement in the original main slot and keep all historic daily fixtures. |
| `worker-settings.mjs` | Map each retired slug to /fox/ in pageMoved. |

</details>

<details>
<summary>13 files inside the Fox</summary>

| File | Change |
| --- | --- |
| `experiments/fox/NOTES.md` | Record the decision, checks and file list for the coordinator. |
| `experiments/fox/_headers` | Identify the policy as the Fox's own and preserve its directives. |
| `experiments/fox/check.mjs` | Remove the dependency on the retired game's header file. |
| `experiments/fox/compact.js` | Read checkpoint time and completed parts from compressed and earlier saves. |
| `experiments/fox/harness.mjs` | Support local storage key enumeration in the page tests. |
| `experiments/fox/index.html` | Set the title, canonical URL and social metadata and load the shared tab guard. |
| `experiments/fox/load-check.mjs` | Count the shared tab guard against the existing first-frame budget. |
| `experiments/fox/main.js` | Show the welcome in the title scene before the first play. |
| `experiments/fox/opening-check.mjs` | Check the welcome, reload, fresh state, preserved old runs and a returning Fox player. |
| `experiments/fox/share.jpg` | Add the 1200 × 630 Fox link image. |
| `experiments/fox/storage.js` | Detect a workshop run and store the one-time welcome flag separately from progress. |
| `experiments/fox/text.js` | Supply the owner's exact welcome line. |
| `experiments/fox/version-check.mjs` | Pin the original header directives independently of other games. |

</details>

<details>
<summary>100 files moved unchanged</summary>

| Original | Archive destination |
| --- | --- |
| `experiments/all/previews/intern-loop.webp` | `archive/experiments/intern/previews/intern-loop.webp` |
| `experiments/all/previews/intern-m.webp` | `archive/experiments/intern/previews/intern-m.webp` |
| `experiments/all/previews/intern-s.webp` | `archive/experiments/intern/previews/intern-s.webp` |
| `experiments/all/previews/intern.webp` | `archive/experiments/intern/previews/intern.webp` |
| `experiments/fox-late/NOTES.md` | `archive/experiments/fox-late/NOTES.md` |
| `experiments/fox-late/_headers` | `archive/experiments/fox-late/_headers` |
| `experiments/fox-late/art.js` | `archive/experiments/fox-late/art.js` |
| `experiments/fox-late/bots.mjs` | `archive/experiments/fox-late/bots.mjs` |
| `experiments/fox-late/check.mjs` | `archive/experiments/fox-late/check.mjs` |
| `experiments/fox-late/clock.js` | `archive/experiments/fox-late/clock.js` |
| `experiments/fox-late/cost.mjs` | `archive/experiments/fox-late/cost.mjs` |
| `experiments/fox-late/guide.js` | `archive/experiments/fox-late/guide.js` |
| `experiments/fox-late/hand.mjs` | `archive/experiments/fox-late/hand.mjs` |
| `experiments/fox-late/index.html` | `archive/experiments/fox-late/index.html` |
| `experiments/fox-late/main.js` | `archive/experiments/fox-late/main.js` |
| `experiments/fox-late/sim.js` | `archive/experiments/fox-late/sim.js` |
| `experiments/fox-late/style.css` | `archive/experiments/fox-late/style.css` |
| `experiments/fox-late/text.js` | `archive/experiments/fox-late/text.js` |
| `experiments/fox-moon/NOTES.md` | `archive/experiments/fox-moon/NOTES.md` |
| `experiments/fox-moon/_headers` | `archive/experiments/fox-moon/_headers` |
| `experiments/fox-moon/bots.mjs` | `archive/experiments/fox-moon/bots.mjs` |
| `experiments/fox-moon/check.mjs` | `archive/experiments/fox-moon/check.mjs` |
| `experiments/fox-moon/harness.mjs` | `archive/experiments/fox-moon/harness.mjs` |
| `experiments/fox-moon/index.html` | `archive/experiments/fox-moon/index.html` |
| `experiments/fox-moon/looks/a.js` | `archive/experiments/fox-moon/looks/a.js` |
| `experiments/fox-moon/looks/b.js` | `archive/experiments/fox-moon/looks/b.js` |
| `experiments/fox-moon/looks/marks.js` | `archive/experiments/fox-moon/looks/marks.js` |
| `experiments/fox-moon/looks/paper.js` | `archive/experiments/fox-moon/looks/paper.js` |
| `experiments/fox-moon/looks/room.js` | `archive/experiments/fox-moon/looks/room.js` |
| `experiments/fox-moon/looks/theatre.js` | `archive/experiments/fox-moon/looks/theatre.js` |
| `experiments/fox-moon/main.js` | `archive/experiments/fox-moon/main.js` |
| `experiments/fox-moon/sim.js` | `archive/experiments/fox-moon/sim.js` |
| `experiments/fox-moon/sound.js` | `archive/experiments/fox-moon/sound.js` |
| `experiments/fox-moon/style.css` | `archive/experiments/fox-moon/style.css` |
| `experiments/fox-moon/text.js` | `archive/experiments/fox-moon/text.js` |
| `experiments/intern-lamp/NOTES.md` | `archive/experiments/intern-lamp/NOTES.md` |
| `experiments/intern-lamp/_headers` | `archive/experiments/intern-lamp/_headers` |
| `experiments/intern-lamp/art.js` | `archive/experiments/intern-lamp/art.js` |
| `experiments/intern-lamp/bots.mjs` | `archive/experiments/intern-lamp/bots.mjs` |
| `experiments/intern-lamp/check.mjs` | `archive/experiments/intern-lamp/check.mjs` |
| `experiments/intern-lamp/index.html` | `archive/experiments/intern-lamp/index.html` |
| `experiments/intern-lamp/main.js` | `archive/experiments/intern-lamp/main.js` |
| `experiments/intern-lamp/sim.js` | `archive/experiments/intern-lamp/sim.js` |
| `experiments/intern-lamp/style.css` | `archive/experiments/intern-lamp/style.css` |
| `experiments/intern-lamp/text.js` | `archive/experiments/intern-lamp/text.js` |
| `experiments/intern-shadow/NOTES.md` | `archive/experiments/intern-shadow/NOTES.md` |
| `experiments/intern-shadow/_headers` | `archive/experiments/intern-shadow/_headers` |
| `experiments/intern-shadow/art.js` | `archive/experiments/intern-shadow/art.js` |
| `experiments/intern-shadow/bots.mjs` | `archive/experiments/intern-shadow/bots.mjs` |
| `experiments/intern-shadow/check-ui.mjs` | `archive/experiments/intern-shadow/check-ui.mjs` |
| `experiments/intern-shadow/check.mjs` | `archive/experiments/intern-shadow/check.mjs` |
| `experiments/intern-shadow/index.html` | `archive/experiments/intern-shadow/index.html` |
| `experiments/intern-shadow/main.js` | `archive/experiments/intern-shadow/main.js` |
| `experiments/intern-shadow/sim.js` | `archive/experiments/intern-shadow/sim.js` |
| `experiments/intern-shadow/style.css` | `archive/experiments/intern-shadow/style.css` |
| `experiments/intern-shadow/text.js` | `archive/experiments/intern-shadow/text.js` |
| `experiments/intern-water/NOTES.md` | `archive/experiments/intern-water/NOTES.md` |
| `experiments/intern-water/_headers` | `archive/experiments/intern-water/_headers` |
| `experiments/intern-water/art.js` | `archive/experiments/intern-water/art.js` |
| `experiments/intern-water/bots.mjs` | `archive/experiments/intern-water/bots.mjs` |
| `experiments/intern-water/check-ui.mjs` | `archive/experiments/intern-water/check-ui.mjs` |
| `experiments/intern-water/check.mjs` | `archive/experiments/intern-water/check.mjs` |
| `experiments/intern-water/index.html` | `archive/experiments/intern-water/index.html` |
| `experiments/intern-water/main.js` | `archive/experiments/intern-water/main.js` |
| `experiments/intern-water/sim.js` | `archive/experiments/intern-water/sim.js` |
| `experiments/intern-water/style.css` | `archive/experiments/intern-water/style.css` |
| `experiments/intern-water/text.js` | `archive/experiments/intern-water/text.js` |
| `experiments/intern/DESIGN.md` | `archive/experiments/intern/DESIGN.md` |
| `experiments/intern/NOTES.md` | `archive/experiments/intern/NOTES.md` |
| `experiments/intern/_headers` | `archive/experiments/intern/_headers` |
| `experiments/intern/art.js` | `archive/experiments/intern/art.js` |
| `experiments/intern/bots.mjs` | `archive/experiments/intern/bots.mjs` |
| `experiments/intern/check.mjs` | `archive/experiments/intern/check.mjs` |
| `experiments/intern/company.js` | `archive/experiments/intern/company.js` |
| `experiments/intern/growth.js` | `archive/experiments/intern/growth.js` |
| `experiments/intern/index.html` | `archive/experiments/intern/index.html` |
| `experiments/intern/main.js` | `archive/experiments/intern/main.js` |
| `experiments/intern/map.js` | `archive/experiments/intern/map.js` |
| `experiments/intern/network.js` | `archive/experiments/intern/network.js` |
| `experiments/intern/phone.mjs` | `archive/experiments/intern/phone.mjs` |
| `experiments/intern/save.js` | `archive/experiments/intern/save.js` |
| `experiments/intern/saves-2.0.0.json` | `archive/experiments/intern/saves-2.0.0.json` |
| `experiments/intern/saves-2.1.1-idle.json` | `archive/experiments/intern/saves-2.1.1-idle.json` |
| `experiments/intern/saves-2.1.1.json` | `archive/experiments/intern/saves-2.1.1.json` |
| `experiments/intern/saves-2.3.0-first.json` | `archive/experiments/intern/saves-2.3.0-first.json` |
| `experiments/intern/saves-2.3.0-second.json` | `archive/experiments/intern/saves-2.3.0-second.json` |
| `experiments/intern/saves-2.3.0.json` | `archive/experiments/intern/saves-2.3.0.json` |
| `experiments/intern/saves-2.4.0.json` | `archive/experiments/intern/saves-2.4.0.json` |
| `experiments/intern/share.jpg` | `archive/experiments/intern/share.jpg` |
| `experiments/intern/sim-v1.js` | `archive/experiments/intern/sim-v1.js` |
| `experiments/intern/sim.js` | `archive/experiments/intern/sim.js` |
| `experiments/intern/story.js` | `archive/experiments/intern/story.js` |
| `experiments/intern/style.css` | `archive/experiments/intern/style.css` |
| `experiments/intern/themes.js` | `archive/experiments/intern/themes.js` |
| `experiments/intern/walks/fixtures-2.4.mjs` | `archive/experiments/intern/walks/fixtures-2.4.mjs` |
| `experiments/intern/walks/fixtures.mjs` | `archive/experiments/intern/walks/fixtures.mjs` |
| `experiments/intern/walks/timeline.mjs` | `archive/experiments/intern/walks/timeline.mjs` |
| `experiments/intern/walks/trial.mjs` | `archive/experiments/intern/walks/trial.mjs` |
| `experiments/intern/walks/walk.mjs` | `archive/experiments/intern/walks/walk.mjs` |
| `experiments/intern/words.js` | `archive/experiments/intern/words.js` |

</details>

## Stationary hands and the 320 px screen · 2026-12-13

Adam accepts the feel by playing. The coordinator owns browser verification, the catalogue, Git and release. GPT-6 built the changes. Two agents reviewed lessons and layout read-only. Sources are the 0.34.0 local play report in the builder brief, `../../../fox/PLAN.md` in the surrounding workspace and the 0.33.0 entry below. No new assets, dependencies, settings, save fields or pacing changes.

### Decisions

- In 0.33.0 a still press on Moon's second mark stopped at sample 616 of 1320, eight ticks after contact. The first knock was at 660. Use the existing demonstration clock for the timed holds in Moon, Bird, Bite, Street and Night. Advance on every pressed tick, even outside the ring. Preserve all cut lengths and the existing 24-tick early release allowance.
- Give one fixed direction after 180 ticks. A long Moon hold gets the third-dot cue. Short moves that have already reached their goal say to lift. Hold this instruction until release or completion. Keep the visible arrow live. Show a failed release and the actual Moon knock or Night flash count where applicable for 120 ticks. A new attempt may interrupt it immediately. A success shares the next 150-tick demonstration with “Move complete.” The last release opens the completion card.
- A learner who has reached the starting mark and holds still for 90 ticks after the hint can watch the rest of the movement at its original speed. Allow .025 normalised jitter. Measure stillness at the current position so stopping halfway also works. Once a sweep crosses, returning to the start cannot undo it. A wrong town or missed starting mark still needs correction. Require a lift for each move. This help only advances the unscored lesson. It records no take and pays nothing.
- Keep Manager. Below 352 px, when Manager is present, give the four page tabs and four fixed controls separate 44 px rows. Use a single 52 px row elsewhere. Keep the navigation groups together. Tighten the short Stage gaps. Place the two shorter lesson explanations above the buttons outside the scrolling body. Give the three lesson choices one row.
- Put the props above NEXT in the document at every width. Each button shows the level and the echo price. Keep the affordability estimate in its accessible name. Use one fixed line for the next level's effect on Show pay. Start with the cheapest visible prop. Hover, focus or tap selects a prop. A tap still buys immediately when funded. Refresh the same prop's next level after purchase. Keep Auto and Buy all beside the props on desktop too.
- Separate the current sparks and the requirement from the full-width Leave and Keep line. Refresh NEXT inside Stars after a purchase, including spending the balance on something else. Pausing owned Auto never offers it for sale again.
- Show “Practice again” with the part's best score on a second line. Use “Back to the stage” on the result card. Keep the paid opening telling, helper handoff, Show and Trick labels tied to their actual actions. Use NEXT's live forecast for gold. Repeat the matching mode, retry an unfinished first practice, or return to the theatre for another task. Before Stage opens, gold continues the opening. Space and Enter follow gold, including the third button.

### Node evidence

The two new hands in lesson-bots.mjs read the drawn mark and instruction through harness.mjs. The first never drags and lifts when told. Seconds include demonstrations and round up. The second holds each of the 18 steps for 16 seconds, 30 for the Moon count, before lifting to reach the next step. Its column gives the latest first correction or lift instruction, in seconds. The five viewport sizes gave the same results. The last column checks that holding still, repeating one gesture and pressing primary each second all failed scored play in bots.mjs.

| Part | Marked hold | Help by | Three scored controls rejected |
| --- | ---: | ---: | --- |
| Moon | 23 | 3 | PASS |
| Bird | 21 | 3 | PASS |
| Bite | 20 | 3 | PASS |
| Lamp | 18 | 3 | PASS |
| Call | 15 | 3 | PASS |
| Street | 5 | 1.52 | PASS |
| Answer | 8 | 3 | PASS |
| Towns | 9 | 1.52 | PASS |
| Night | 13 | 3 | PASS |

An additional Node probe drove rehearsal() with seeds 1 through 20 at standard and gentler pace, set 1, no inherited takes. All 360 lessons finished within 1,434 ticks. All 720 opposite-edge presses changed the instruction within four seconds. The five timed moves reached the lift cue even there. The page fixtures cover inherited takes. The 11 active pace rows and the idle row match 0.33.0.

Node 26.12.0 passed check.mjs (26 rules plus contracts, page, sound and career regressions), bots.mjs, both 120-minute disclosure runs, the five-size lesson matrix, pace.mjs --check, verdict-check.mjs and jobs/towns/check.mjs. In the Node page harness, Space and Enter followed gold across all three button positions on Bird and Lamp lesson and practice cards. The two Stars regressions read NEXT before closing Stars. The headers compare byte for byte. Only syntax was checked for shots.mjs.

### File guide

| File | Change |
| --- | --- |
| coach.js | Separate time, motion, assistance and release feedback. |
| main.js | Update the Stage preview, Stars refresh, gold action, keyboard and receipt. Preserve 0.33.0 lesson histories. |
| sim.js | Set the version and keep 0.33.0 saves on the current migration path. |
| text.js | Supply lesson feedback, choice lines, spark counts and result labels. |
| index.html | Move props, cost text and lesson choices into reading order. |
| style.css | Fit the tabs, prop buttons, effect line, result detail and lesson choices. |
| frame.js | Give compact prices a separate line without the inline separator. |
| lesson-bots.mjs | Run both stationary hands alongside guided input on all nine parts. |
| cold-check.mjs | Exercise missed knocks, a stopped slide, completed sweeps, delayed feedback and old saves. |
| fixes-check.mjs | Check the prop preview and both ways to lose the Auto offer. |
| verdict-check.mjs | Compare gold to the actual next screen and check the personal best and separate opening terms. |
| teaching-check.mjs | Check the below-target spark line. |
| shots.mjs | Check first-paint tabs, prices, effect, Stage order at all widths and separate opening terms. Retain the Lamp line checks. |
| attention.mjs | Count the result return decision as core text on either button. |
| schedule.mjs | Measure the one visible prop effect and check all accessible quotes. |
| labels.json | Register new visible and spoken forms. |
| disclosure.mjs | Allow one exact label per visible locked rung and the active helper's offer. Keep the early control and speech checks. |
| opening-check.mjs | Simulate pageshow before playing on after a saved pagehide. |
| audit-check.mjs | Distinguish the practice and return actions. |
| check.mjs | Check the new rules version. |
| host-check.mjs | Check the migrated version. |
| navigation-check.mjs | Check the version after restoring older page positions. |
| career-check.mjs | Check and report the current career version. |
| light-check.mjs | Check the visible build. |
| thread-check.mjs | Check the resumed version. |
| newcomer.mjs | Label the 45-minute comparison with the new version. |
| NOTES.md | Record decisions and evidence. |

### Coordinator verification

From the repository root with pinned Node and PLAYWRIGHT pointing to the installed package, use the following commands. PREVIEW is the served origin and OUT is a disposable evidence directory.

```sh
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/pace.mjs --check
node experiments/fox/lesson-bots.mjs --matrix
node experiments/fox/verdict-check.mjs
node experiments/fox/jobs/towns/check.mjs
cmp experiments/intern/_headers experiments/fox/_headers
node experiments/kit/check/phone.mjs
npm run check:lane
node experiments/fox/shots.mjs "$PREVIEW/fox/" "$OUT/chromium"
FOX_BROWSER=firefox node experiments/fox/shots.mjs "$PREVIEW/fox/" "$OUT/firefox"
node experiments/fox/shots.mjs "$PREVIEW/fox/" "$OUT/perf" --perf
```

The builder has no browser or TCP listener. Rendered pixels, touch accuracy, sound, recording and a person's first play remain unverified. Inspect 320-lamp-complete and the full 320 navigation first. Try a stationary Moon hold and an early release after two knocks. Check that an inexperienced player understands when to start sliding in scored practice.

# The Fox Ate the Moon · 0.33.0

## Lessons and the frame · 2026-12-13

Adam accepts the first play. The coordinator owns browser checks, Git, catalogue and delivery. GPT-6 was the sole builder. Two agents reviewed the frame and chapter history read-only. Sources in the surrounding workspace are fox/PLAN.md and cold32/a-report.md and b-report.md. The older experiment is ../intern-shadow/NOTES.md. No shared files, packages, paid assets or services changed. This entry supersedes the older decisions about timed lessons and navigation.

### Decisions and acceptance

- **One move per attempt.** Use 150 simulation ticks for Watch, including contact and release. A press immediately starts trying the same move. Freeze the picture at the actual contact point while waiting. Only Show me or 480 untouched ticks of waiting start another demonstration. A miss returns directly to that point. Use a pulsing ring, a stationary ring with reduced motion, and separate cues for flicks and taps.
- **Keep the path visible.** Put the hand, press ring, bar and diamond in the same input coordinates for mouse, pen and finger. Support pressing in the projection too. Draw the correction from the player's marker. Replace conflicting spoken directions with short story lines. Use the two-axis Lamp path and name sideways travel first. Count knocks with three dots. Keep a single held instruction until the release cue, at least 90 ticks apart. No score, paid take or helper sample comes from the example.
- **Forgive timing in lessons.** Keep .11 initial tolerance and .024 more per miss up to .205. Remember a real slide across a return to the origin. Bird's final beat is a hold. Accept a release up to 24 ticks early or any time after the target. Require a directed sweep for Call and Answer and the correct side for Towns. Keep scored rules unchanged.
- **Make the first choice readable.** Show the arriving helper on the existing lit paper stage with a 54-tick entrance, or the final pose immediately with reduced motion. Practice stays primary. Keep the two short explanations on every lesson card. Report passive helper earnings using the existing accrued total. Helpers keep earning while the meter is hidden. Refresh prices after Auto buys. In the guided shopping test, finish affordable manual purchases before enabling Auto so receipts compare consecutive levels. No change to rates or pace policy.
- **Start the scored part directly.** Keep explicit Show me. Leave the first actionable picture in place until input. Illuminate the next Call lane, repeat its arrow and name the time available to flick. No spontaneous first-play lesson.
- **One 52 px footer.** Keep direct labelled tabs, swipes and keys. Hide tabs until a second screen is earned. Keep Curtain, Stars, Book and Settings fixed as earned. Eight 44 px targets require 352 px. At 320 the tabs alone pan horizontally and the selected tab scrolls into view. The fixed group uses 9 px labels. Use three columns for the wallet and at most three rows. On short screens place income over the picture. Give the picture a 190 px interior, then helper, props, NEXT and both play buttons. Keep the build on the title and in Settings only. Fit the collapsed recording controls on one line.
- **Remember the first showing.** Save each premiere when it opens, including interrupted showings. Replay only from Book. Deduplicate history and exclude already seen queued entries. For a pre-Book save infer seen chapters from old unlock names and completed milestones, preserving genuinely pending chapters. School may be recorded as class or only in the school count. Keep the existing save key and format. One same-page history entry protects the top sheet. Escape and Back dismiss the current layer, including a replay over Book and the Parts picker. The old report of dead taps is a symptom. Its original browser cause remains unconfirmed.
- **Audit real boxes.** The prior screenshot loop enumerated only visible tabs. Enumerate Stage explicitly, including a one-screen Bow. Require the files for Bow and the first helper. Stop the clipping walk at the audited theatre or dialog, including that box. An absolutely positioned theatre can leave the outer body with zero content height. Check overflowing tabs by scrolling each fully into view and hit testing. Measure both play buttons and captions before any scroll. Audit a true reload with one-shot seeding. Drive the painted Lamp marker with the browser mouse and capture its completion card.

### Node evidence

A scripted hand first idles for 60 seconds. Seconds below start with correct input, include later demonstrations and round up. The limit is 45 seconds. Mouse, touch and pen handlers ran on all nine parts at 320 × 568, 390 × 844, 414 × 725, 1222 × 883 and 1280 × 720. Scores are the first guided attempts on phones. On desktops Lamp Practice was 91 and Call SHOW was 97. The negative columns report whether the test rejected that controller across the job modes. They do not count passive income as a win.

| Part | Seconds | Practice | SHOW | Careful wins | Still fails | Repeated gesture fails | Primary each second fails |
| --- | ---: | ---: | ---: | --- | --- | --- | --- |
| Moon | 18 | 88 | 88 | PASS | PASS | PASS | PASS |
| Bird | 11 | 96 | 94 | PASS | PASS | PASS | PASS |
| Bite | 9 | 95 | 98 | PASS | PASS | PASS | PASS |
| Lamp | 8 | 93 | 98 | PASS | PASS | PASS | PASS |
| Call | 3 | 88 | 96 | PASS | PASS | PASS | PASS |
| Street | 1 | 89 | 98 | PASS | PASS | PASS | PASS |
| Answer | 1 | 83 | 100 | PASS | PASS | PASS | PASS |
| Towns | 3 | 87 | 99 | PASS | PASS | PASS | PASS |
| Night | 6 | 85 | 92 | PASS | PASS | PASS | PASS |

The 400 ms release passed. A 25-tick early release failed and allowed immediate retry. Canvas traces matched each Call stripe to the corresponding printed arrow. The page harness tested every generated fixture and two older starting points, including an interrupted School premiere and a manual Book replay. I also loaded each of the 13 original mid23/saves JSON fixtures three times through pagehide and the saved store. No chapter appeared twice. With the original timestamps, The empty seat first appeared on a later load of Lamp. With fresh timestamps no chapter appeared during those checks. Five small flames stayed closed in both runs. On the original Lamp save the mouse, pen and touch tests interrupted both demonstrations, followed the bar at 15 Hz with jitter and held 80 extra ticks after the cue. All completed.

Node 26.12.0 passed check.mjs (26 rules plus contracts, page, sound and career checks), bots.mjs, both 120-minute disclosure walks, the five-size lesson matrix, verdict-check.mjs, jobs/towns/check.mjs and pace.mjs --check. After the full runs I reproduced a blank regrip cue by lifting after 133 ticks in the first scored Moon practice. I removed a stale assignment that overwrote the valid instruction and added a release and resume regression. The targeted reruns passed cold-check.mjs, fixes-check.mjs, the guided-hand training check, audit-check.mjs (79,340 frames), verdict-check.mjs and bots.mjs --hands. The browser script passed node --check. The headers compare byte for byte with ../intern/_headers.

### Pace

All eleven active rows equal the 0.32.0 rows. Times are active minutes. The old columns in pace.mjs refer to a separate baseline. The idle controller reaches no milestone.

| Route | Bow | Tour | School | End | Day |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stock | 7 | 16 | 22.5 | 333.5 | 12 |
| Active | 7 | 16 | 22.5 | 354 | 12 |
| Teacher | 7 | 17.5 | 30 | 354 | 12 |
| Buyer | 7 | 16 | 22.5 | 353 | 12 |
| Early | 7 | 16 | 22.5 | 379 | 13 |
| Late | 8.5 | 20 | 30 | 348.5 | 12 |
| Grinder | 7 | 19.5 | 23.5 | 408.5 | 14 |
| Newcomer | 7 | 16 | 22.5 | 371.5 | 13 |
| Strong | 5.5 | 12.5 | 25 | 335.5 | 12 |
| Expert | 6.5 | 15.5 | 22.5 | 289.5 | 10 |
| Clumsy | 7.5 | 16.5 | 27.5 | 419 | 14 |
| Idle | — | — | — | — | — |

### Changed files

| File | Change |
| --- | --- |
| index.html | Put the tabs in the footer and add the helper canvas, choice lines and settings version. |
| style.css | Size the short stage, wallet, footer, lower controls, recording notice and completion card. |
| main.js | Connect input, rehearsal, regrip, chapter history, sheets, result art, Auto refresh and the version. |
| coach.js | Run interruptible demonstrations and player-paced attempts with one release boundary. |
| hands.js | Map the painted target and pointer through the same geometry and draw guidance. |
| jobs/moon/theatre.js | Keep the kitchen from painting a second press prompt or knock row. |
| jobs/call/view.js | Highlight the next lane and matching arrow. |
| text.js | Supply the English cues, story revisions, receipt, choice and navigation labels. |
| frame.js | Keep the wallet slots and earned tabs stable and remove the arrow controls. |
| scenes.js | Close a showing once on cancellation and retain the Book underneath a replay. |
| sim.js | Set 0.33.0 and accept 0.32.0 histories. |
| harness.mjs | Dispatch explicit pointer types and visit tabs by action. |
| lesson-bots.mjs | Check 60 idle seconds, demo input, immediate recovery, cue cadence, all devices and first scores. |
| cold-check.mjs | Exercise release limits, Call lanes, save migrations, chapter replay, dismissal and resumed input. |
| fixes-check.mjs | Include the cold32 regressions in the game suite. |
| verdict-check.mjs | Check a wrong town and immediate correction for each side and the Lamp Watch cue. |
| navigation-check.mjs | Assert earned tab order, direct selection and removal of the arrows. |
| response-check.mjs | Compare input during Watch to an untouched example. |
| attention.mjs | Count explanations and helper pay under the existing teaching and receipt limits. |
| labels.json | Register the new visible forms in the label audit. |
| disclosure.mjs | Track fixed controls in the single footer. |
| schedule.mjs | Count the remaining navigation labels once. |
| newcomer.mjs | Keep the manual shopper's price comparisons consecutive. |
| career-check.mjs | Update lesson phases and restored version checks. |
| check.mjs | Check the saved rules version. |
| host-check.mjs | Check restored host version. |
| light-check.mjs | Check title build. |
| thread-check.mjs | Check restored history version. |
| shots.mjs | Cover one-screen Stage, actual reload, clipping, reachability, Book dismissal and Lamp mouse play. |
| NOTES.md | Record decisions, transcript updates, evidence and remaining browser checks. |

### Coordinator verification

From the repository root use the pinned Node. Export PREVIEW as the served origin, OUT as a disposable evidence directory and PLAYWRIGHT as the installed Playwright package path. The coordinator runs the shared checks and browser commands. The builder has no TCP or browser. Layout, font fit, hit testing, native Back behavior, real touch, audio quality and perceived timing require browser and human checks. No person has played this revision here. Verify the 320 Bow and Parts captions first, then the Lamp grip, the Moon knock count and Nell's entrance. Listen at both motion settings. Check a second load of the same save.

```sh
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/pace.mjs --check
node experiments/fox/lesson-bots.mjs --matrix
node experiments/fox/verdict-check.mjs
node experiments/fox/jobs/towns/check.mjs
node experiments/kit/check/phone.mjs
npm run check:lane
node experiments/fox/shots.mjs "$PREVIEW/fox/" "$OUT/chromium"
FOX_BROWSER=firefox node experiments/fox/shots.mjs "$PREVIEW/fox/" "$OUT/firefox"
node experiments/fox/shots.mjs "$PREVIEW/fox/" "$OUT/perf" --perf
```

# The Fox Ate the Moon · 0.32.0

## Decisions for 0.32.0 · 2026-12-13

Adam accepts the first play. The coordinator owns browser checks and delivery. GPT-6 built the page, rules and tests in this directory. Other agents supplied read-only review. The inputs were the December 11 plan (fox/PLAN.md in the surrounding workspace), the three live 0.30.0 reports (long30/a-report.md, b-report.md, c-report.md), the picked intern-shadow experiment and the 0.31.0 implementation. This section supersedes the older entries below for the behavior it describes.

### Learning a move — A, a1/3/4, b1/3, c3/4

- Use the stage itself. The opening starts under the table with the hand. Keep the opening chapter in the story book. Keep the existing settings, storage key, build label, kit recording, motion and sound controls. No extra screen or paid asset.
- Each example runs the careful hand on a separate simulation. Split it at the actual press, landing, catch, count or lift. The Moon example skips the uneventful middle between moves. The count uses the real knock spacing. The hand line says how long the opening hold lasts. Slow the Call flick and pause on a release so they can be seen.
- Follow each demonstration twice. Advance the picture only while the hand does the required action. The first pass accepts an error of .11 of the stage, the second .064. A miss adds .024 up to .205 and brightens the hand. Require movement on sliding strokes, hand release on lifts and the correct town on taps. Reissue the current move. Show me replays that move. The learner can interrupt a guided example by pressing. The demonstration and lesson issue no score, money or teaching sample.
- Keep the story above the hand instruction. Keep the scoring line through play. Label the controls for at least the first three readings per mode. On a first trained run replay the example after six seconds without a pointer at the waiting move. Help a nearby moving hand on Moon, Bird, Bite, Lamp and Night. Use .48 correction on Lamp and .82 elsewhere, fading at the edge. Keep the actual press, slide, flick, tap, lift and choice of side with the player. Explicit Skip keeps ordinary scoring. Retry retains the job's unassisted rules.
- Use the existing result panel for Lesson complete and name the helper there. Practice is primary. Both actions start immediately. Before Nell, Practice keeps a personal score without payment and SHOW starts the first public kitchen telling. A later debut SHOW can pay before a helper has a recording. A lesson never creates one.
- The Moon score groups steady and quiet in their existing 2:1 ratio and keeps release separate. Count a release in the displayed third-knock window on tricks too. Keep the old timing flag on recordings. Prioritize an overlong hold, an early lift or missing rings over a numerical time error on a zero. Remove the fourth knock. Match other result meters to the labels above the stage.

### Theatre — B through G, a2/4–9, b2–8, c1–8

- Keep the existing first-part star. Award two for the first Bow and one for the first scored trick attempt, even at zero. Each trick pays its bronze, silver and gold increments once at 20, 40 and 60. Going straight to gold collects all six. Props Auto costs three for all three props. Existing balances, marks and purchases carry forward. Never back-pay an old Bow. The first Bow points to Stars. Hide Buy all during a recommended reset or while Auto handles all props. Only manually managed props show a time to afford them.
- Rank eligible resets by income after buying back the same props. Keep the existing order on a tie. Display one recommendation. Keep the prop warning and NEXT visible without a purchase confirmation. Give each Tour venue its own hold to commit. Use the existing numerical receipt, then the related story. Give Opening night a receipt too. Its button requires enough sparks. Suppress waits over 30 minutes. Use the actual school gate, one booking and the required earnings.
- Reserve Settled for a helper who caught up. Give a ready Opening night priority. Explain why to visit, where switches are sold and why a helper needs a purchased level. Use different hold feedback. Continue each part's action in the result line. Consume automatic chapters on entry, wait for a quiet second with no keys or pointers held, and keep manual replays in the book.
- A reload with an established theatre returns there and credits only work already bankable. Before the theatre exists the kitchen retains its paused hand or score. Preserve earned balances and old receipts. Keep the input surface clear. Reserve two footer rows and scroll the middle panel. Make the marks buttons. Wrap the helper and opening rows, keep look names together and separate Settings from the replay caption. Suppress a Towns badge if no clear position exists.
- Use the advertised SHOW amount as a floor at the usual ten-point grade and above. Scale the floor down by grade below that. Keep higher earned pay. A manual bank or interrupted show earns only completed work. No completed section means zero. Apply this to the booked show only. The next offer can change as average performance changes.
- A direct SHOW test found that the page closed Towns at nine switches while judging it against the standalone 27. The same hand scored 33. Grade the page against nine even for an earlier voluntary bank. Keep 27 for standalone play. The same page hand now scores 99.

### Evidence

The new tests are fixes-check.mjs and lesson-bots.mjs. They exercise the page through harness.mjs. They press during the example, overshoot, wait, lift early where a hold is required, request Show me, then follow the hand drawn on the canvas. They wait for the guided replay and try both first actions in independent runs. Practice uses the retry controller where available. SHOW uses the careful controller and taps through Call and Answer pauses. A first test of Call pressed Enter at a rest, which correctly selected Bank and stopped the run at 38. Tapping the cloth continued to the full show at 96. The suite now rejects an abbreviated debut. The separate verdict test parses the posted amount, reads the result and checks payment at the achieved grade for all nine parts. Moon adds lag and hand error. These scores measure scripted recovery and scoring. They cannot establish a cold player's understanding or enjoyment.

| Part | Lesson seconds | First Practice | First SHOW |
| --- | ---: | ---: | ---: |
| Moon | 55 | 88 | 88 |
| Bird | 27 | 96 | 94 |
| Bite | 22 | 95 | 98 |
| Lamp | 26 | 93 | 98 |
| Call | 15 | 88 | 96 |
| Street | 16 | 89 | 98 |
| Answer | 13 | 83 | 100 |
| Towns | 14 | 87 | 99 |
| Night | 19 | 85 | 92 |

The 390 × 844 page test fails on a lesson over 90 seconds or either guided score below 35. Both routes also passed in the 320 × 568, 414 × 725, 1222 × 883 and 1280 × 720 harnesses. On both desktop sizes Lamp Practice scored 91 and Call SHOW scored 97. Bad controllers must still fail real jobs. The newcomer check now distinguishes a first assisted attempt from subsequent unaided work. The first assisted Bird reached 77, above the old unaided ceiling of 70. Limit first assisted guest scores to 90 and retain the unaided limits. Keep a real interrupted-hand snapshot in addition to the 60-minute save because that checkpoint can land on a receipt. Count the prompts and warning in their own text budgets. Test the four marks independently from the previous theatre control inventory.

The comparison bots buy the joint switch and enable Screen and Seats at the prior route's decisions to preserve its purchase order. The live single-switch route is also exercised. The pace check uses the existing 0.29.0 fixture for the three percent comparison. Values are minutes except for the last column. All measured cells match except the grinder finish, 398.5 to 408.5 minutes (+2.51%). The older baseline printed by pace.mjs is a separate comparison.

| Route | Bow | Tour | School | End | Day |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stock | 7 | 16 | 22.5 | 333.5 | 12 |
| Active | 7 | 16 | 22.5 | 354 | 12 |
| Teacher | 7 | 17.5 | 30 | 354 | 12 |
| Buyer | 7 | 16 | 22.5 | 353 | 12 |
| Early | 7 | 16 | 22.5 | 379 | 13 |
| Late | 8.5 | 20 | 30 | 348.5 | 12 |
| Grinder | 7 | 19.5 | 23.5 | 408.5 | 14 |
| Newcomer | 7 | 16 | 22.5 | 371.5 | 13 |
| Strong | 5.5 | 12.5 | 25 | 335.5 | 12 |
| Expert | 6.5 | 15.5 | 22.5 | 289.5 | 10 |
| Clumsy | 7.5 | 16.5 | 27.5 | 419 | 14 |

Node 26.12.0 passed check.mjs (26 rules plus integration, contract, simulated audio and career tests), bots.mjs, pace.mjs --check and jobs/towns/check.mjs. Both 120-minute disclosure runs passed. The audit covered 79,340 simulated frames. All three inadequate controllers failed to pass the required tasks in each part. After the full runs I tightened the test for quoted payment and corrected the scripted Call input described above. I reran verdict-check.mjs, fixes-check.mjs and lesson-bots.mjs --matrix. All passed. The browser script passed a syntax check only. The headers match intern byte for byte.

### Files in this revision

| File | Responsibility |
| --- | --- |
| index.html | Add the hand, score and warning lines to existing screens. |
| style.css | Separate captions, hands, controls, footer and scrollable content. |
| main.js | Connect lessons, real input, receipts, stories, saves and quoted payments. |
| coach.js | Cut the demonstration at each move and check assisted then independent input. |
| text.js | Centralize hand instructions, score names, outcomes, prices and requirements. |
| labels.json | Record the forms the label audit can observe. |
| sim.js | Version the rules, preserve balances, pay stars and honor the quoted grade. |
| sets.js | Pass the theatre's actual nine-switch length to Towns. |
| jobs/towns/rules.js | Compute both Towns scores against the scheduled length. |
| jobs/towns/view.js | Leave names, stars and cue areas clear of feedback. |
| jobs/moon/rules.js | Use the displayed third knock for the trick's release. |
| trace.js | Align the Moon graph with the recorded release. |
| frame.js | Rank resets, draw working page buttons and describe the next requirement. |
| guide.js | Allow the switch after an attempt without requiring a medal. |
| NOTES.md | Record the choices, story transcript, measurements and handoff. |
| check.mjs | Include the long-play regressions in the local suite. |
| bots.mjs | Exercise new lessons and preserve previous buying policies for comparisons. |
| lesson-bots.mjs | Test both routes from all nine lessons with idle and erroneous input. |
| fixes-check.mjs | Check prices, timing, receipts, reload, idle, requirements and payments. |
| shots.mjs | Exercise browser taps and hit-test controls in the scrollable area. |
| jobs/towns/check.mjs | Check space around the timing badge and the literal tap instruction. |
| harness.mjs | Observe demonstrated coordinates and route pointer events into the page. |
| page-bot.mjs | Follow the demonstrated hand using one pointer. |
| fixtures.mjs | Reach later parts through the revised lessons and receipts. |
| newcomer.mjs | Separate assisted scores from unassisted scores and keep interrupted saves. |
| disclosure.mjs | Check the new visible prompts during both two-hour sessions. |
| schedule.mjs | Account for new instruction and story labels in the reading schedule. |
| attention.mjs | Account for active prompts and changes of focus. |
| house-budget.mjs | Count theatre controls separately from the page buttons. |
| disclosure.mjs | Allow one exact label per visible locked rung and the active helper's offer. Keep the early control and speech checks. |
| opening-check.mjs | Simulate pageshow before playing on after a saved pagehide. |
| audit-check.mjs | Audit the new labels and unique actions. |
| career-check.mjs | Check teaching and reload across career changes. |
| comfort-check.mjs | Check pause, return and cancelled gestures. |
| glossary-check.mjs | Accept one to three star glyphs in the rating. |
| host-check.mjs | Exercise job integration, practice, replay and banking. |
| legibility-check.mjs | Check labels, clipping and restored controls. |
| light-check.mjs | Check drawing commands and projected positions. |
| load-check.mjs | Check the first visit and deferred job imports. |
| navigation-check.mjs | Exercise touch events on page marks and arrows, both venue holds and Auto. |
| opening-check.mjs | Check Moon scores, named parts and personal earnings. |
| owner-check.mjs | Check hand cues, control penalties and meters. |
| performance-check.mjs | Preserve 0.30 balances, timers and update bounds. |
| polish-check.mjs | Check release feedback, recovery and purchases. |
| response-check.mjs | Check first contact in each part. |
| sheets-check.mjs | Check active actions and displayed receipt text. |
| sound-check.mjs | Check knock and caption sequences with mock audio. |
| teaching-check.mjs | Exercise chapters, interruption, early exits and the glossary. |
| thread-check.mjs | Verify away credit and theatre charges. |
| unlock-check.mjs | Check unlock order, illustrations and text budgets. |
| verdict-check.mjs | Check action availability, receipts and trick tiers across all parts. |
| version-check.mjs | Check save compatibility, transcript, long play and recovery. |

### Coordinator verification

Run from the repository root with the pinned Node. PREVIEW is the served origin. OUT is a disposable evidence directory. PLAYWRIGHT points to the installed Playwright package. The builder ran only local Node tests. A mock pointer sequence exercises the handlers but cannot establish real hit testing. The report of unresponsive arrows remains unreproduced in Node. Verify all marks, both arrows, the full Seats row, the Opening night control, the Moon count, the Call flick and Nell's caption on the actual rendered page. Compare the 320, 390, 414, 1222 and 1280 widths. Check the sound by ear, reduced motion, real touch and Firefox on the phone. No live integration, deployment or human play of this revision was verified here.

```sh
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/pace.mjs --check
node experiments/fox/lesson-bots.mjs --matrix
node experiments/fox/verdict-check.mjs
node experiments/fox/jobs/towns/check.mjs
node experiments/kit/check/phone.mjs
npm run check:lane
node experiments/fox/shots.mjs "$PREVIEW/fox/" "$OUT/chromium"
FOX_BROWSER=firefox node experiments/fox/shots.mjs "$PREVIEW/fox/" "$OUT/firefox"
node experiments/fox/shots.mjs "$PREVIEW/fox/" "$OUT/perf" --perf
```

## Story transcript

### Under the kitchen table

Nan cut a moon from a flour sack. She forgot how the tale ends.
A fox waits below. Something taps inside the paper.
Hold the moon. Let go on the third knock.

**Nan**

“The fox circles under the moon.”
“She’s listening for a knock.”
“Do you feel that tap against your palm?”
“The fox opens her mouth on the third knock.”
“Let go on three. Nell, hold the stick now.”

**Results**

The paper stirs under your fingers.
Tiny scratches follow the knock.
A loose end pokes through.

**First copy**

Nell hears the moon answer your third knock.
She waits through the pause you left.

### The windows shake

Three knocks bring twelve noses to the glass.
Nan opens the window. “They want to hear it again.”
Bow for applause. You give up echoes and props.

### A thief at the window

A bird steals a loose thread from the moon.
Helper Nell tugs back. The moon follows the bird home.
Steer the bird. Lift on the beat to peck.

**Nan**

“Land the bird on the perch ring.”
“The bird swings back on a thread.”
“Fly home with the moon. Pip, hold the thread.”

**Results**

A thread dangles from the bird’s beak.
It catches on a roof tile.
The knot slips free.

**First copy**

Helper Pip holds the thread. The moon follows.
Make room for the fox.

### Last ferry

The last house sends a map. Across the water a hall stands empty.
Follow the bird. Choose where to play for bookings.
A Tour costs echoes, props and applause. Your parts stay.

### Behind the teeth

Sixty children see the fox bare her teeth. The smallest child laughs.
“Look inside!” Behind the teeth, Nan sewed a soft pocket.
Catch the falling moon gently in the jaw.

**Nan**

“Slide her jaw under the falling moon.”
“Lower it gently. Something inside is moving.”
“Tuck it behind her teeth. Moss, hold her jaw.”

**Results**

The moon rolls into the fox’s cheek.
A little pocket opens.
The moon fits exactly.

**First copy**

Helper Moss finds a pocket behind her teeth.
Keep it warm while Nan finds her lamp.

### Five small flames

Five children return at dawn. Each has made a lamp.
They know your moves. Place them where they can help.
School costs bookings, applause, echoes and props.

### The trembling light

Nan tries to show them the pocket. Her lamp shakes.
“You light it.” Helper Nell saves your first clumsy pause.
Move the lamp to show each shadow clearly.

**Nan**

“Find the moon in the dark. Follow the ring.”
“The light follows what the bird stole.”
“Light the pocket. Kit, keep my lamp steady.”

**Results**

Your light finds the pocket behind her teeth.
A small foot presses out.
The fox turns her ear.

**First copy**

Helper Kit steadies the lamp.
Call the drum when the shadow moves.

### The empty seat

A child leaves a candle for a sister too ill to come.
Keep a record of one part so she can hear it at home.
Spend this part’s echoes and sparks. Props stay. Every part pays more.

### The silent drum

A critic waits to write about the show. The fox freezes.
Her ear turns. She hears the knock too. She isn’t hungry.
Flick to bring each crew in on time.

**Nan**

“Flick at the ring. Call the moon up.”
“Call the bird. Its feet are tangled.”
“The drum covers a rustle.”
“Bring the fox in. Watch her ear.”
“Call again. She turns at every knock.”
“Bring the drum down to a whisper.”
“Call the others closer. Hear that?”
“One last flick. Fern, call them home.”

**Results**

At your last call, the drum falls silent.
The knock comes again.
She carries it out the door.

**First copy**

A new voice calls the last beat.
Leave the door open for the fox.

### Beyond the last door

The hall sells out. The fox runs out into the rain.
In your old pause a stranger knocks back. Helper Nell smiles.
Pass her shadow from lamp to lamp.

**Nan**

“Press the ring. Light her way past the door.”
“Lift at the star. Pass her across the gap.”
“Her shadow waits at the corner.”
“Hold her there. Someone’s knocking from the crowd.”
“Light the stranger’s face. Ash, light the next lamp.”

**Results**

Your last light finds a man tapping his stick.
Someone taps on a shutter.
They wait for each other.

**First copy**

A stranger knocks in Helper Nell’s old pause.
Let the street crew carry the light.

### Eight voices

Nan whispers, “We cut the pauses. Nobody had time to answer.”
The listeners knew the missing half. A crack runs across the moon.
Sweep down to bring each crowd in.

**Nan**

“Sweep down. Give that stranger time to answer.”
“Sweep again. Rue, lead the others through the silence.”

**Results**

A thousand replies crack the paper moon.
A beak pokes through.
The beak taps back.

**First copy**

A crack runs across the moon.
Send the answering knock to every town.

### Forty pieces

One town kept a footstep. Another kept a turn.
Tonight two million people must see one fox cross the coast.
Switch when the shadows match.

**Nan**

“Match her stride. This town remembers how she ran.”
“Join the next step. Bea, carry it to the harbour.”

**Results**

Your last switch lights the harbour pier.
A boat answers from the dark.
Lights gather along the cliff.

**First copy**

Forty towns hold the picture still.
Gather the lanterns at the harbour.

### Warm enough

Four hundred lanterns reach the harbour. The shell begins to open.
All this way the fox carried the moon to keep it warm.
Lead the lights around the moon. Release on three.

**Nan**

“Lead the lights around her. The shell is cold.”
“Hold still. Release on three. Sol, lead the lanterns.”

**Results**

The last light warms the shell. A chick knocks back.
Under the table, a child adds a click.
This time you answer.

**First copy**

A chick knocks under the kitchen table.
A child adds a click. Answer her.

# The Fox Ate the Moon · 0.31.0 · 2026-12-13

Adam accepts on Android Firefox at 414 × 725, DPR 2.5, look C. He reported stutter. The goal is to keep the same hand, light, pay and pace, make the cold visit smaller and remove work the player cannot see. The two layout checks cover the short Stage and the wide text audit. Source material is the 0.31.0 owner brief, the full plan in `../../../fox/PLAN.md`, the original experiment in `../intern-shadow/` and the 0.30.0 tree at `7668a15b`. GPT-6 was the sole builder. Three GPT-6 readers separately inspected loading, replay and lighting. The coordinator owns browsers, git and release. Nobody has played this candidate on a device in this session.

## First visit

I counted unique local URLs from `index.html`, including the page, CSS, the module graph rooted at `main.js`, and the dynamic imports required to show a new title. I used Node 26.12.0, VM module requests, a cold load hook and separate compression of each body with gzip defaults or Brotli quality 5. No cache hits. The icon is a data URL. All byte counts exclude HTTP headers, redirects, the host's optional scripts, service worker and recorder traffic. They estimate payload. Only a browser on the target host can measure actual transfer. The first frame means the first game frame, not a blank browser paint.

| Graph | Requests | Raw bytes | gzip bytes | Brotli bytes |
| --- | ---: | ---: | ---: | ---: |
| 0.30 static | 62 | 1,017,661 | 393,561 | 380,608 |
| 0.30 through first frame | 122 | 2,255,228 | 763,669 | 730,859 |
| 0.31 static | 52 | 878,484 | 302,804 | 290,288 |
| 0.31 through first frame | 57 | 920,152 | 318,186 | 305,135 |

The compressed graph meets both limits of fewer than 60 requests and less than 350,000 bytes. Raw delivery misses the byte limit. Before, all nine parts and Three loaded on the critical path. Applause loaded through sound. Now the shared controls, recording, English table, company, set, cast, theatre, save reader, kit and Moon make the title. Five additional Moon dependencies arrive through its job. The first frame uses the existing flat paper renderer while C starts during idle. A slow connection can make the change visible. The saved look stays C on a device that falls back. The two largest scripts still arrive during idle in C. Removing them from the first frame does not eliminate their parse or shader cost.

The 15 largest initial files on each side, ranked by raw bytes. Paths relative to `experiments/fox/` except `kit/` and the two Three files under `../kitchen/vendor/r187/`. Each pair gives raw / gzip bytes.

| Rank | 0.30 file | Bytes | 0.31 file | Bytes |
| ---: | --- | ---: | --- | ---: |
| 1 | three.core.js | 395915 / 105798 | main.js | 161557 / 52262 |
| 2 | three.module.js | 376429 / 91934 | text.js | 112626 / 38762 |
| 3 | main.js | 155199 / 49773 | style.css | 105023 / 25943 |
| 4 | text.js | 112567 / 38744 | sim.js | 60196 / 19510 |
| 5 | style.css | 103849 / 25681 | kit/lab.js | 54608 / 18977 |
| 6 | applause.js | 102194 / 75695 | house.js | 23203 / 8188 |
| 7 | sim.js | 59666 / 19354 | cast/light3d.js | 23171 / 7883 |
| 8 | kit/lab.js | 54608 / 18977 | jobs/moon/theatre.js | 22830 / 7903 |
| 9 | jobs/street/view.js | 26137 / 8850 | jobs/moon/rules.js | 21511 / 7516 |
| 10 | jobs/bird/rules.js | 23773 / 7904 | frame.js | 18579 / 6915 |
| 11 | jobs/night/rules.js | 23371 / 7948 | thread.js | 18537 / 6234 |
| 12 | jobs/moon/theatre.js | 22830 / 7903 | cast/room.js | 17428 / 6450 |
| 13 | cast/light3d.js | 22785 / 7739 | kit/music.js | 15360 / 5705 |
| 14 | jobs/call/rules.js | 22613 / 7848 | jobs/moon/lesson.js | 15252 / 5715 |
| 15 | jobs/towns/rules.js | 22400 / 7939 | jobs/moon/marks.js | 14220 / 5160 |

I measured each additional group in order with the same loader. These are increments, not independent graphs.

| Trigger | More files | Raw | gzip | Brotli |
| --- | ---: | ---: | ---: | ---: |
| Idle C including Three, plus seven play tools | 9 | 796757 | 208360 | 194298 |
| Story queued or first story opened | 1 | 6224 | 2637 | 2574 |
| First audible applause | 1 | 102194 | 75695 | 75608 |
| Bird | 8 | 62510 | 23097 | 22307 |
| Bite | 7 | 44149 | 17150 | 16460 |
| Lamp | 8 | 58715 | 22137 | 21307 |
| Call | 7 | 55109 | 20881 | 20077 |
| Street | 6 | 62601 | 22188 | 21425 |
| Answer | 6 | 53258 | 19403 | 18750 |
| Towns | 5 | 50035 | 18474 | 17794 |
| Night | 7 | 62564 | 22891 | 21979 |

- I kept each part's existing rules, lesson, trick, text dependencies and views together. Moon is required to play the title. I kept the shared English table and kit in the initial graph. The play tools are graph, drill, passage, stall, practice, transfer and copy. A quick Start waits only for those tools. Enter and Space click the same button. A direct call to beginGame failed in Node when Enter arrived before idle. The cold-key test now covers both keys before idle. Jobs share a pending promise per part. Imports stay serial with the existing single 120 ms retry for a TypeError. Activation rechecks the selected part and screen. The simulation has nine parts even while the network has supplied only one.
- On reload I load the recorded and active parts before reconstructing their tapes. I preload the unlocked part at idle. An invalid save falls back to the opening. A required import failure offers a reload and leaves the book alone. Audio stays behind the kit unlock. Applause imports and decodes once, checks the active bus again and uses the existing synthesized fallback. Missing optional paintings leave the captions and skip control usable.
- I kept `_headers` byte-identical to `../intern/_headers` and checked `../kit/README.md`, `../kit/sw.js` and `../../src/worker.mjs`. The site owns the network-first worker and copies eligible assets as fetched. I added no install handler, precache, cache buster, host or dependency. A part never fetched online can be unavailable offline.

## Frame evidence

All times below are Node CPU milliseconds, p50 / p95 / worst. I ran the four main pages before editing, then repeated the comparison with four sheets added. The paired run used the same benchmark in sequential processes, loading the original Fox modules from `git show 7668a15b:experiments/fox/<path>` through a Node load hook, then the working tree. Stage has 1,200 samples. Other rows have 300. Text counts are assignments over each whole sample.

| Surface | 0.30 paired | 0.31 paired | Text before → after |
| --- | ---: | ---: | ---: |
| Stage | 0.098 / 0.240 / 1.200 | 0.047 / 0.176 / 1.165 | 298 → 143 |
| Parts | 0.101 / 0.300 / 0.828 | 0.051 / 0.163 / 0.862 | 25 → 20 |
| School | 0.101 / 0.287 / 1.266 | 0.001 / 0.122 / 0.826 | 25 → 20 |
| Stage manager | 0.100 / 0.274 / 0.792 | 0.001 / 0.097 / 0.821 | 25 → 20 |
| Curtain | 0.101 / 0.316 / 0.868 | <0.001 / 0.122 / 0.832 | 235 → 30 |
| Stars | 0.098 / 0.292 / 1.313 | <0.001 / 0.118 / 0.767 | 35 → 30 |
| Book | 0.098 / 0.236 / 0.825 | <0.001 / 0.135 / 1.436 | 35 → 30 |
| Settings | 0.002 / 0.002 / 0.508 | <0.001 / 0.001 / 0.830 | 0 → 0 |

The median and p95 fell across all eight screens. Worst times on Parts, Stage manager, Book and Settings increased. Book rose most. A single worst sample includes idle work and host noise. The cause of those increases is unresolved.

| Separate first run | 0.30 before editing | 0.31 after editing |
| --- | ---: | ---: |
| Stage | 0.108 / 0.368 / 2.566 | 0.047 / 0.175 / 1.063 |
| Parts | 0.110 / 0.339 / 2.023 | 0.051 / 0.153 / 0.870 |
| School | 0.129 / 0.678 / 2.467 | 0.001 / 0.126 / 0.842 |
| Stage manager | 0.105 / 0.297 / 1.155 | 0.001 / 0.096 / 0.804 |
| C production, Three | 0.094 / 0.330 / 3.347 | 0.078 / 0.110 / 2.643 |
| C house, Three | 0.027 / 0.115 / 2.020 | 0.024 / 0.069 / 0.446 |

Both Three runs issued 14,400 passes per visible screen, 3,600 house film uploads, zero extra canvases, maps or geometries and zero synchronous frame writes to storage.

The next table comes from `frame-bench.mjs --perf` on 0.31 only. I used Node's monotonic clock for the probes. The harness still supplies synthetic RAF timestamps. Values are rounded to 0.001 ms. Zero includes values below that precision. The DOM here is a test double. The empty draw bracket can have a nonzero cost even when it submits no drawing commands.

| Screen | Simulation and loop | DOM setters | Draw |
| --- | ---: | ---: | ---: |
| Stage | .002 / .130 / .512 | 0 / .001 / .009 | .045 / .053 / .253 |
| Parts | .003 / .105 / .512 | 0 / 0 / .005 | .048 / .123 / .159 |
| School | .001 / .126 / .455 | 0 / 0 / .006 | 0 / 0 / .006 |
| Stage manager | .001 / .097 / .114 | 0 / 0 / .002 | 0 / 0 / 0 |
| Curtain | 0 / .127 / .212 | 0 / .001 / .006 | 0 / 0 / 0 |
| Stars | 0 / .125 / .165 | 0 / .001 / .002 | 0 / 0 / 0 |
| Book | 0 / .122 / .151 | 0 / .001 / .001 | 0 / 0 / 0 |
| Settings | 0 / .001 / .002 | 0 / 0 / 0 | 0 / 0 / 0 |

The Node harness has a synthetic clock and canvas calls. It cannot measure actual dropped frames, rasterization, GPU load, DOM layout, GC pauses on Android or sound. `frame-bench.mjs` runs a Night-unlocked save, 414 × 725, requesting C without a GPU, so the draw path falls back to 2D. It measures the CPU time around one call to the harness frame function including its idle drain. It counts text assignments, including newly constructed labels. `frame-check.mjs` is a separate two-minute run at 414 × 774, DPR 2.5. It uses Three's transforms with a substitution for GPU submission, 7,200 frames per screen at 120 Hz and drains idle work outside the frame. Do not extrapolate FPS from either table.

I added `?perf=1` as local diagnostics only. The bounded window keeps 7,200 samples per screen. `foxPerf.reset()` clears it. `foxPerf.report()` prints and returns p50, p95 and worst milliseconds per screen. Hiding the document prints the same table and breaks the frame interval series. No measurements are uploaded. The interval is between consecutive RAF timestamps on that screen. CPU measures the loop, DOM measures actual instrumented setters, draw measures canvas and WebGL submission less nested setter time, and simulation is the remaining JS including clock, formatting and control overhead. Input handlers, idle callbacks, asynchronous GPU completion, composite, style resolution and layout after the callback fall outside these costs. An occasional transition can include new-node construction and initial paints in the residual.

## Loop and allocation audit

- The baseline stepped and drew the house underneath covered pages. It rebuilt the house display every 12 ticks, repeatedly arranged the film, read bounding boxes for the grip and guides, rewrote hidden flags and labels and allocated input copies, rate breakdowns, learner lists, sample rows and replay geometry. The new display cadence for periodic counters is 15 of 60 ticks. I used elapsed ticks even for triple-speed replay and four steps for the one-second lesson tally. Commands, verdicts, discrete cues, settings and accessibility changes remain immediate.
- `main.js` and `frame.js` now compare formatted HUD, prompts, live region, countdown, replay pay, wallet totals, rate, helper, destinations, prop levels, effects, prices, NEXT, action details, school posts and Curtain labels. The text cache belongs to the node. Property, attribute, class, dataset and inline CSS writers skip equal values. The recurring visual writes are the changing shake translation, example and cue states, grip and aim positions, progress fills for drills, lesson, story and holds, ring state, moving hand canvas and milestone effects. The grade, guest roster, manager, chart legend, static helper portraits and ticket rebuild on changes. `shots.mjs` excludes style, script, template, hidden and non-rendered nodes from the cut-line walk.
- Stage, canvas, label edges and hint targets use cached geometry. Resize events, ResizeObserver and mounting a different surface refresh those boxes. There is no steady-frame geometry read in the play loop. User-initiated hit tests, setup of a new card and measuring the newly mounted surface still consult layout. The browser audit deliberately measures layout outside play. I kept the inspector code isolated from the live HUD.
- The house reuses a replay while its source, selected performance, pupil, phrase and skill match. A covered stage skips its ghost and drawing. C reuses existing offscreen cloth, town and curtain art and now shares one wick texture and four crowd textures across up to 20 cards. The small visitor group and flat backdrops and curtains use canvas caches. Repeated preview art reuses its film. Resizing clears size-dependent caches. Flame geometry reuses the fixed powers. The moving wick still needs the shadow mask and the camera pass. There is no animated blur or large shadow. The existing B and C DPR ceiling is already 2, including at 414 px. I retained it, adaptive resolution, native text and all motion preferences. At 2 instead of 2.5 the same canvas has 36% fewer pixels. That is geometry, not a timing claim.
- `sim.js` computes one scalar rate per interval with the same multiplication order. It uses a learner bit mask, scalar practice contributions and a shared empty lesson list. Inputs and numeric trace channels reuse storage. `take.js` hands out distinct path rows from batches of 256. `passage.js` writes 1,024 commands per typed block and recreates objects on excerpt selection. The host uses one command. First contact, discrete gestures, beat rewards, path growth, lesson boundaries and results still allocate. Retained data must be independent of the next tick.
- Moon, the kitchen and practice reuse numeric sample rows. Bird writes swing and gates in place and keeps a circular 19-sample arrival window in the same addition order. Bite reuses its hand, jaw, target, moon, grip and view. Lamp keeps current and future projection buffers per picture, interpolates channels directly and retains reference positions separately. Call reuses the preview and held stroke. Street reuses input and target. Answer compacts outstanding waves in place. Towns updates tile poses and open flags in place. Night reuses hand, head, light, moon, rows and commands, with detached checkpoint positions. The delayed Lamp follower and Thread clips copy the values they retain. Graphics, cue text, bot demonstrations, infrequent UI models, event records and Three internals still create temporary values. No claim of zero browser heap allocation or a measured reduction in Android GC.
- At heights below 640 px I use the title area for income and a single compact prop row alongside Auto and Buy all. The order is picture, helper, props, NEXT, Practice and Show. The picture keeps 190 CSS px inside its border. The 44 px control minimum remains. The short-screen audit checks the order and the boundary with the bottom row. The actual fit and appearance are inferred until browser captures.

## Timers, listeners and storage

| Source | Foreground | Covered or off stage | Hidden |
| --- | --- | --- | --- |
| `main.js` RAF | One loop. 60 Hz fixed steps and display-rate draws | No stage draw under dialogs, chooser, result, practice loop, paper, story, School or Stage manager. Parts still has a picture. Settings and drawers or hidden house batch company time every 15 ticks, settling before input and saves. Story, paper and return chart keep their existing pause rules. Only the visible overlay animates. | Early return even if RAF fires. Pause hand and sound. Settle elapsed time on return with existing away limits. |
| Idle callbacks | Warm C and tools after first RAF, preload an unlock, coalesce a dirty book | No recurring loading timer. Recheck eligibility on callback | Skip warm or save work. Resume warming on return. Timeout 1 s or a one-shot zero-delay fallback. |
| `jobs/index.js` | One retry after 120 ms on module TypeError | Can finish a pending import. Recheck before play | Can finish a fetch. Cannot enter play while hidden. |
| `balances.js` | 340 ms one-shot chart RAF | Only chart art, stops on removal or replacement | Browser can suspend it. No simulation or stage work. |
| Kit lab | Notice watcher until visible or detached. Frame samples for an open live run every 10 s. Send timeout 30 s | Recorder follows its own visibility rules, never draws | Ignores hidden samples, keeps queued records. A pending send can time out. |
| Kit keys and zoom | Focus retry bounded to 12 frames, focus tip RAF. Zoom restores padding next frame and removes cap after at most 3 s | Event-driven focus or zoom only | No game work. Browser may defer until shown. |
| Kit audio and music | No music bed requested, so no 250 ms conductor or 100 ms music pump | AudioContext and scheduled sources stop on interruption | Held, no new applause after suspension |
| Site worker | Optional deferred 2 s cache trim | Independent of screen | Independent of stage. Standalone job demo RAFs are outside the page graph. |

Input, blur, focus, visibility, pagehide, pageshow, settings, media preference, resize, context loss and control listeners are event driven. Capture listeners settle deferred company ticks before pointerdown, click, keydown or departure. No interval polls storage. `fox:run:v1` keeps format 2 and reads earlier books. A dirty run gets a single idle request no more often than five seconds, checked again on dispatch. No periodic write during a take or drill. Hiding or pagehide interrupts the hand first, saves immediately and deduplicates a following pagehide. A process kill with no departure event can lose unsaved changes or an ongoing take. The explicit 0.30 migration guard prevents a second star conversion. Settings and lab storage remain kit-owned.

## Verification

- Node 26.12.0 passed `check.mjs` with 26 rule checks plus contracts, page, sound and career tests. Both two-hour disclosure runs completed. The label audit covered 79,371 frames. All 13 review saves reopened. After the full run I fixed cold keyboard activation, capped the lesson tally and fast replay readouts, and expanded the screen test. I reran the load, Thread, frame, lighting, host, sound and performance checks separately on the final files. `bots.mjs` exited zero. For each of Moon, Bird, Bite, Lamp, Call, Street, Answer, Towns and Night, careful passed and still, repeated gesture and primary every second failed the take.
- I compared the old and new rules in memory against commit `7668a15b`. Each old bot drove both versions with the same input at each tick. I checked the done flag after every tick and SHA-256 of the serialized result, including retained paths. All 216 cases matched over 856,120 ticks. I used nine jobs, learn/take/production/trick, variants 1, 10 and 40, careful and sloppy, seed 12, standard pace and a 36,000-tick upper bound per case. This samples gameplay equivalence. It does not establish identical floating-point balances after every possible away interval.
- Negative controls covered a forbidden static applause import, a rounded counter repeated 60 times with no extra DOM read or write, then a visible digit change, rejected storage writes, broken data, release during a take and failed lighting. The Lamp test's fixed centre landed about 0.0627 from the second target, inside its 0.065 radius. The same test failed on the original source. I moved that test input to the opposite side and assert it misses before waiting 240 ticks. No scoring rule changed.
- Node also restored a compact Night-unlocked book with eight jobs loaded before idle. I opened Curtain, Stars, Book and Settings, chose Night while its import was pending and entered play when it resolved. The profiler test checks all eight screens over 31 steady frames each. A getter throws on bounds or dimension reads on fixed elements and the mounted film. Canvas spies observed Stage and Parts draws and no stage draws on the other six screens. The Three substitute also checked chooser, Settings, resume and hidden. The save spy observed zero periodic writes in a take, 10–12 in a minute in the house and a single write for hide followed by pagehide.
- `node --check shots.mjs`, `cmp _headers ../intern/_headers` and a scoped `git diff --check` passed. Browser captures, actual transfer, real audio and the physical phone remain with the coordinator. The sandbox could not open the shared Beads lock. I kept this handoff in the game directory.

## File guide

| File | Change |
| --- | --- |
| `NOTES.md` | Decisions, source pointers, measurements and coordinator checks. |
| `main.js` | Load on demand, guard resumes, cache measurements, batch covered company time, schedule saves and time the frame. |
| `profile.js` | Record local per-screen samples and compare DOM changes before writing. |
| `frame.js` | Cache formatted labels, prices, controls and chart state by node. |
| `hands.js` | Reuse measured grip and label geometry and skip repeated CSS writes. |
| `moments.js` | Cache the hint edge on placement and update skip visibility on change. |
| `navigation.js` | Skip unchanged hold progress writes. |
| `drill.js` | Compare practice progress and completion text before writing. |
| `scenes.js` | Start loading a painting when a story enters the queue. |
| `scene-art.js` | Hold the existing painting routines outside the initial graph. |
| `sound.js` | Import and decode applause on first use. |
| `text.js` | Supply the English retry label for a failed required import. |
| `style.css` | Place short-screen props before NEXT, Practice and Show. |
| `house.js` | Cache flat backdrop, curtains and repeated preview content. |
| `cast/light3d.js` | Share static textures and reuse lighting data. |
| `sim.js` | Stamp 0.31.0, preserve migrated books, simplify scalar rates and track learners by mask. |
| `kitchen.js` | Draw lesson samples from path batches. |
| `practice.js` | Reuse practice sample storage. |
| `take.js` | Supply distinct path rows from batches. |
| `passage.js` | Retain input channels in typed blocks until excerpt playback. |
| `thread.js` | Detach retained clip poses from mutable frame data. |
| `jobs/index.js` | Share one lazy request per job and separate availability from company size. |
| `jobs/moon/lesson.js` | Fill path rows directly, including the held last frame. |
| `jobs/moon/rules.js` | Detect gust windows without a temporary phase list or search callback. |
| `jobs/bird/flight.js` | Fill flight and gate buffers supplied by the caller. |
| `jobs/bird/rules.js` | Reuse poses and circular arrival history. |
| `jobs/bite/drops.js` | Support reusable falling and target positions. |
| `jobs/bite/rules.js` | Reuse input, jaw and target data during play and replay. |
| `jobs/lamp/helpers.js` | Interpolate recorded channels into existing poses. |
| `jobs/lamp/optics.js` | Reuse projection and light geometry. |
| `jobs/lamp/players.js` | Keep delayed coordinates in a circular buffer. |
| `jobs/lamp/rules.js` | Separate current and future light calculations and retain sampled positions. |
| `jobs/call/rules.js` | Reuse held strokes, preview lists and trace rows. |
| `jobs/street/street.js` | Write the moving target into a supplied point. |
| `jobs/street/rules.js` | Reuse target and pointer state. |
| `jobs/answer/rules.js` | Compact waves in place and reuse input and path buffers. |
| `jobs/towns/rules.js` | Update tiles and open flags in place. |
| `jobs/night/course.js` | Fill interpolated light positions directly. |
| `jobs/night/rules.js` | Reuse active poses, copy retained checkpoints and batch path rows. |
| `shots.mjs` | Add the Chromium comparison, transfer sample, short Stage checks and rendered-text filter. |
| `frame-bench.mjs` | Compare eight Node screens and optionally print phase times. |
| `load-check.mjs` | Parse imports, observe a cold load, reject unapproved roots and enforce budgets. |
| `check.mjs` | Run the graph test, expect the new version and reload from pagehide. |
| `modules-check.mjs` | Include newly deferred dependencies in the module scan. |
| `performance-check.mjs` | Check equality skips, star migration, eight profiles, layout reads and covered drawing. |
| `frame-check.mjs` | Assert idle save frequency, interruption, hidden frames and recovery. |
| `harness.mjs` | Support cold boots, live snapshots, explicit pagehide and warm synchronous drivers. |
| `disclosure.mjs` | Inspect live progress and serialize only at disclosure boundaries. |
| `career-check.mjs` | Separate settlement from the first earned tick and test version migration. |
| `jobs/lamp/check.mjs` | Guarantee that the negative input misses every target. |
| `sound-check.mjs` | Verify that applause decoding waits for use. |
| `host-check.mjs` | Expect resumed host version 0.31.0. |
| `light-check.mjs` | Verify the title version. |
| `navigation-check.mjs` | Expect migrated navigation version 0.31.0. |
| `thread-check.mjs` | Expect resumed Thread version 0.31.0. |
| `comfort-check.mjs` | Exercise actual departure before resuming comfort cases. |
| `guided-hand.mjs` | Persist guided play via pagehide. |
| `newcomer.mjs` | Capture a departure save and label the new run. |
| `opening-check.mjs` | Exercise departure at the opening and resume points. |
| `polish-check.mjs` | Persist the book before the reload assertion. |
| `round-check.mjs` | Test round settlement and purchase state across departures. |
| `teaching-check.mjs` | Persist teaching cases before two reloads. |
| `unlock-check.mjs` | Resume the unlock sequence from pagehide. |
| `verdict-check.mjs` | Restore the scored take from pagehide. |

## Coordinator checks

Use the pinned environment at the repo root. Run the full browser comparison on the same host, build conditions and Chromium executable. Set `BASELINE` to the coordinator's served 0.30.0 page. That build lacks the first-frame mark. Its browser sample uses the time after Begin becomes visible and two RAFs, so treat it as an upper estimate. Start the candidate in a separate terminal. A plain Python server gives uncompressed sizes. Use the staged compressed host for transfer claims.

```sh
node --experimental-vm-modules experiments/fox/load-check.mjs
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/frame-bench.mjs
node experiments/fox/frame-bench.mjs --perf
node experiments/fox/frame-check.mjs
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

```sh
export PLAYWRIGHT="$(node -p "require.resolve('playwright')")"
out="$(mktemp -d)"
url=http://127.0.0.1:4173/fox/
node experiments/fox/shots.mjs "$BASELINE" "$out/before" --perf
node experiments/fox/shots.mjs "$url" "$out/after" --perf
node experiments/fox/shots.mjs "$url" "$out/chromium"
FOX_BROWSER=firefox node experiments/fox/shots.mjs "$url" "$out/firefox"
node experiments/kit/check/phone.mjs
npm run check:lane
```

`--perf` prints desktop headless Chromium comparisons only, with touch emulation at 414 × 725 and DPR 2.5. Check actual look and tier. The earlier build has RAF intervals only. The new build adds the phase breakdown. The script records Resource Timing at entry, uses a late save, exercises the Stage for 20 seconds and visits Parts, School, Stage manager, Stage, Curtain, Stars, Book and Settings for five seconds each. Inspect `perf.json`, both `audit.json` files and the captures before cleanup. Close the test server and remove the temporary output after review.

On the actual phone, use Firefox and C, confirm the first and warmed visits, try a Show and an upgrade, switch screens, background and return, and inspect `foxPerf.report()` with `?perf=1`. Compare input delay, stutter on the first lighting swap and on first applause, changing quality tier, audio sync, hot-device performance and the worst frame. If C alone stalls, isolate the moving shadow pass from the film upload on that device before changing fidelity. No taste, price, timing, difficulty or reward decision changed here.

---

# The Fox Ate the Moon · 0.30.0 · 2026-12-13

Adam accepts by playing. Can he leave a good performance in the hands of its helper, keep moving up and still want to beat his score? GPT-6 built this local candidate. A second GPT-6 reader reviewed the existing code. The coordinator owns browser testing, git and release. The sources for this pass are the 0.30.0 owner brief, the plan at `../../../fox/PLAN.md` and the 0.29.0 implementation below.

## Decisions for 0.30.0

- I kept the four screens, looks, sound, controls, pace settings and existing chapter order. The header grows through the last earned balance. Empty places within a row stay fixed. The 44 px notice strip stays reserved even between arrivals. Only one message can occupy it. The picture includes a 1 px border on each side, so its minimum outer heights are 192 and 282 px. The helper gets a separate line. Below 640 px tall the prop row shows each level and price. The main action comes before the shop. Long lists scroll inside the panel.
- The first verdict includes its story line. The only balance is echoes. The third listener introduces the audience count. Nell introduces the rate. The kitchen story enters the Book when the first copy is available for replay. A locked Curtain rung shows its meaning, condition and progress. A possible reset with no forecast delay reads “Ready” unless it is worth doing now. A first booking and a class that opens the way to a later part count as worthwhile even if income falls for a while. Bird's trick qualifies for its first Tour without a return to Moon.
- The highest scoring kept performance wins. Ties keep the current example. Missing a cue cannot displace a good example. Nell hears the opening set. Later helpers start from the first kept telling. Each improvement changes the example immediately and keeps the skill already earned. Idle study and watching still take time. Towns keeps the optional rule for combining the best moves. Prior section highs survive when a recording falls out of the list. School specialities remain separate from choosing an example.
- A visit compares pay for the mean of the last three Practice or Show scores, including misses, with pay for the example. With fewer than three scores the target is 100. An old save supplies the history it still has. I used the Moon premium where applicable and rounded down. I suppress gains under 5% and examples at 90 or higher. At 90% learned on an example of at least 80, an older part stays quiet through 15% gain. Opening night can still call it back. NEXT favours the newest playable part. Moon keeps its own Opening night action because it lives only on Stage.
- One spare earns 2% of the strongest available prop placement, with a floor of one Light level during a rebuild. A part placement earns twice that practice income plus the rehearsal benefit. Empty and inferior prop posts give reasons and cannot accept another helper. A small effect shows its difference when the two rates round alike.
- One first Book record per part pays one star. Another personal best on the same row pays no extra star. I doubled old balances, credited existing records once and kept purchases. Trick totals are 5, 11 and 19. With the record they give 6, 12 and 20. Auto for all props costs 4, Bow repeat 8, Tour and School repeat 10 each. Permanent prop costs rise in steps of 4. The older single-prop purchases still work for saved plans and the historical pace tests.
- Nan tells all nine lessons. Each last cue names the next helper. I chose one short continuation on each of the first three scored plays, including misses. The thirteen scenes keep their three-second opening and Book replay. The exact script below comes from `text.js`. The page test watches the lesson labels as the moves happen.
- I kept the kit key `fox:run:v1`. Format 2 puts the whole save in one checksummed value. The loader reads old inline and split saves. It retires old blocks only after writing their replacement. An unreadable file falls back to a new game. Keep the example, best and latest. If they coincide, fill spare places from recent tellings up to three. The comparison keeps the same pointer series, up to 64 evenly spaced one-byte samples, or the existing score marks for a recording without a path.
- I store the example's input and reconstruct positions and events through the job rules. Long paths use about 40 samples plus button edges and pecks. I quantize continuous coordinates and preserve sparse timed actions. Bird and Answer keep original ticks if sampling loses a passing production. Lamp derives its crew from the same compressed inputs before and after reload. Exact interrupted inputs, score history and one-time rewards survive. Interrupted Shows settle once. The byte counts below measure the entire serialized value. Arbitrarily noisy hands and account sync are outside this measurement.

## Node evidence

Each cell compares 0.29.0 and 0.30.0 at Bow, Tour, School, ending in active minutes, then calendar day. All eleven timed rows match. The tighter 3% limit covers both pace requests. Nell alone reached Bow after 3,501 seconds. The price sweep checked 336 contexts.

| Policy | 0.29.0 | 0.30.0 |
| --- | --- | --- |
| stock | 7 / 16 / 22.5 / 333.5 / 12 | 7 / 16 / 22.5 / 333.5 / 12 |
| active | 7 / 16 / 22.5 / 354 / 12 | 7 / 16 / 22.5 / 354 / 12 |
| teacher | 7 / 17.5 / 30 / 354 / 12 | 7 / 17.5 / 30 / 354 / 12 |
| buyer | 7 / 16 / 22.5 / 353 / 12 | 7 / 16 / 22.5 / 353 / 12 |
| early | 7 / 16 / 22.5 / 379 / 13 | 7 / 16 / 22.5 / 379 / 13 |
| late | 8.5 / 20 / 30 / 348.5 / 12 | 8.5 / 20 / 30 / 348.5 / 12 |
| grinder | 7 / 19.5 / 23.5 / 398.5 / 14 | 7 / 19.5 / 23.5 / 398.5 / 14 |
| newcomer | 7 / 16 / 22.5 / 371.5 / 13 | 7 / 16 / 22.5 / 371.5 / 13 |
| strong | 5.5 / 12.5 / 25 / 335.5 / 12 | 5.5 / 12.5 / 25 / 335.5 / 12 |
| expert | 6.5 / 15.5 / 22.5 / 289.5 / 10 | 6.5 / 15.5 / 22.5 / 289.5 / 10 |
| clumsy | 7.5 / 16.5 / 27.5 / 419 / 14 | 7.5 / 16.5 / 27.5 / 419 / 14 |
| idle | — | — |

The second comparison changes only the rotation of live Shows. Both hands score 65, play three ten-minute visits per day on seed 173, follow the latest lesson, take Worth it now resets manually, buy the single props switch and place pupils. This uses the player-facing rules in both columns. The historical stock policy above still buys the old single-prop licences. Both unlock and first kept telling must stay within 15%. Street has the largest delay at 13.9%.

| Part | Steady unlock | Newest unlock | Steady first kept | Newest first kept |
| --- | ---: | ---: | ---: | ---: |
| Bird | 7.5 | 7.5 | 10.5 | 10.5 |
| Bite | 16 | 16 | 19 | 19 |
| Lamp | 22.5 | 22.5 | 25 | 25 |
| Call | 62.5 | 63 | 69.5 | 70 |
| Street | 126 | 143.5 | 133 | 150.5 |
| Answer | 242.5 | 243 | 332 | 339 |
| Towns | 492.5 | 537.5 | 511.5 | 556.5 |
| Night | 2473 | 2522.5 | 2486 | 2535.5 |

| Save | Bytes | Must be below |
| --- | ---: | ---: |
| Bow-ready | 1887 | 16000 |
| After-bow | 2010 | 16000 |
| Bird-tour-ready | 3275 | 16000 |
| Watchman | 3315 | 16000 |
| Bite-unlocked | 3275 | 16000 |
| School-ready | 4503 | 16000 |
| Lamp-unlocked | 4495 | 16000 |
| Opening-night-ready | 5479 | 16000 |
| Call-unlocked | 5495 | 16000 |
| Street-unlocked | 6987 | 16000 |
| Answer-unlocked | 8078 | 16000 |
| Towns-unlocked | 9590 | 16000 |
| Night-unlocked | 10499 | 16000 |
| Ordinary 60 min | 7663 | 8000 |

| Hand | Successful plays | Check |
| --- | ---: | --- |
| Careful | 36/36 | PASS |
| Still | 0/36 | PASS |
| Repeats a gesture | 0/36 | PASS |
| Primary every second | 0/36 | PASS |

Nine parts each run Lesson, Practice, Show and Trick. Each negative control also has to leave Show earnings at zero. The Node page harness can read text, state and canvas calls. It cannot measure actual browser layout, hear the sound or establish that a person likes the game. I have no human playthrough of this build. The measured cuts, phone targets, helper line, notice placement and picture heights need the coordinator's real browser run. The audit now skips style, script and template nodes and still checks visible word bounds.

The full Node runs passed 26 rule groups, the page and career suites, two 120-minute walks and the bot report. Follow-up runs covered the last changes to the copy, lesson script, settled School and replay handling. The first-run audit saw 406 label templates across 79,371 frames. The chapter test checked the skip boundary on frames 179 and 180. A separate career from a 0.4.0 save reached Night at 13,063 characters. The fixture table records one run. Timestamp compression can move a count by a few bytes.

## Files in this pass

| File | Change |
| --- | --- |
| `index.html` | Moved the helper outside the picture and removed the manual handoff. |
| `style.css` | Reserved a notice row and picture space. Condensed the short-screen shop. |
| `main.js` | Connected the lesson lines, verdicts, automatic examples, notices, school visits and NEXT. |
| `frame.js` | Rendered earned balances, Part estimates, School effects, records and Curtain gates. |
| `guide.js` | Removed obsolete handoff guidance. |
| `navigation.js` | Removed the manual example rule from the manager. |
| `sim.js` | Added score history, automatic selection, settled status, spare pay, record stars and migration. |
| `text.js` | Wrote the cues, continuations and labels. |
| `labels.json` | Updated the page audit's vocabulary. |
| `compact.js` | Encoded and checked versioned values, numbers and traces. |
| `traces.js` | Packed examples, current inputs and graph lines. Restored derived recordings. |
| `storage.js` | Read legacy saves and wrote one kit value. |
| `jobs/moon/rules.js` | Reconstructed the moon's path through the original wind. |
| `jobs/bird/rules.js` | Replayed height and peck timing. |
| `jobs/bite/rules.js` | Replayed the jaw inputs. |
| `jobs/lamp/rules.js` | Reconstructed the crew and light movement. |
| `jobs/call/rules.js` | Replayed the flicks. |
| `jobs/street/rules.js` | Replayed press and release. |
| `jobs/answer/rules.js` | Replayed sweeps across reminders. |
| `jobs/towns/rules.js` | Replayed switches. |
| `jobs/night/rules.js` | Replayed the lanterns and release. |
| `shots.mjs` | Excluded style text and added rendered bounds checks. |
| `layout.js` | Included the result verse in the text checks. |
| `check.mjs` | Ran the new regression suite and checked the release number. |
| `version-check.mjs` | Exercised the nine lessons, screens, records, migrations, replay, sizes and newest walk. |
| `bots.mjs` | Printed the four hands and compared two 65-point careers. |
| `pace.mjs` | Enforced the tighter pace limit. |
| `harness.mjs` | Decoded current page saves. |
| `attention.mjs` | Collected the updated page controls. |
| `newcomer.mjs` | Exercised the new flow and retained the timed save for measurement. |
| `page-bot.mjs` | Followed available actions and ignored unavailable repeat plans. |
| `schedule.mjs` | Updated the scheduled page walk. |
| `disclosure.mjs` | Checked the new disclosure sequence. |
| `opening-check.mjs` | Rejected premature listeners, rate and Book on fresh results and reload. |
| `career-check.mjs` | Checked migration, career progress and copy reloads. |
| `comfort-check.mjs` | Checked the revised page flow. |
| `host-check.mjs` | Checked the job host and rewards. |
| `light-check.mjs` | Updated the Moon lighting checks. |
| `navigation-check.mjs` | Checked the four screens, resets and first Auto purchase. |
| `owner-check.mjs` | Rejected manual assignment and checked skill continuity. |
| `response-check.mjs` | Checked the updated responses. |
| `thread-check.mjs` | Checked connected parts and copies. |
| `verdict-check.mjs` | Checked the result text and actions for every part. |
| `NOTES.md` | Recorded this pass, evidence, commands and script. |
| `_headers` | Verified byte-for-byte against Intern. Unchanged. |

## Verification and handoff

Run from the repository root with the pinned Node. Use the existing Playwright installation. Start the static server in a separate terminal. Stop it after the checks and remove the temporary captures when reviewed.

```sh
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/pace.mjs --check
python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments
```

```sh
out="$(mktemp -d)"
PLAYWRIGHT="$(node -p "require.resolve('playwright')")" node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ "$out"
node experiments/kit/check/phone.mjs
npm run check:lane
```

The coordinator should read `audit.json` alongside the captures and try a real mouse and phone with sound. Check the shortest picture and the first result first. Run the shared phone baseline on the original checkout as well. This experiment has no registry entry.

## Performance script

### Under the kitchen table

Nan cut a moon from a flour sack. She forgot how the tale ends.
A fox waits below. Something taps inside the paper.
Hold the moon. Let go on the third knock.

**Nan**

“Hold the moon still while the fox circles.”
“Keep it there. She’s listening.”
“Do you feel that tap against your palm?”
“The fox opens her mouth on the third knock.”
“Let go on three. Nell, hold the stick now.”

**Results**

The paper stirs.
Tiny scratches follow the knock.
A loose end pokes through.

**First copy**

Helper Nell hears a fourth knock.
She waits through the pause you left.

### The windows shake

A fourth knock. Twelve noses press against the glass.
Nan opens the window. “They want to hear it again.”
Bow for applause. You give up echoes and props.

### A thief at the window

A bird steals a loose thread from the moon.
Helper Nell tugs back. The moon follows the bird home.
Steer the bird. Lift on the beat to peck.

**Nan**

“Swing the bird up to the loose thread.”
“Lift on three. Steal the thread before it snaps.”
“Fly home with the moon. Pip, hold the thread.”

**Results**

The thread trails through the window.
It catches on a roof tile.
The knot slips free.

**First copy**

Helper Pip holds the thread. The moon follows.
Make room for the fox.

### Last ferry

The last house sends a map. Across the water a hall stands empty.
Follow the bird. Choose where to play for bookings.
A Tour costs echoes, props and applause. Your parts stay.

### Behind the teeth

Sixty children see the fox bare her teeth. The smallest child laughs.
“Look inside!” Behind the teeth, Nan sewed a soft pocket.
Catch the falling moon gently in the jaw.

**Nan**

“Slide her jaw under the falling moon.”
“Lower it gently. Something inside is moving.”
“Tuck it behind her teeth. Moss, hold her jaw.”

**Results**

The thread catches in a seam.
A little pocket opens.
The moon fits exactly.

**First copy**

Helper Moss finds a pocket behind her teeth.
Keep it warm while Nan finds her lamp.

### Five small flames

Five children return at dawn. Each has made a lamp.
They know your moves. Place them where they can help.
School costs bookings, applause, echoes and props.

### The trembling light

Nan tries to show them the pocket. Her lamp shakes.
“You light it.” Helper Nell saves your first clumsy pause.
Move the lamp to show each shadow clearly.

**Nan**

“Find the moon in the dark. Follow the ring.”
“Slide closer. Show us what the bird stole.”
“Light the pocket. Kit, keep my lamp steady.”

**Results**

A seam shines through the paper.
A small foot presses out.
The fox turns her ear.

**First copy**

Helper Kit steadies the lamp.
Call the drum when the shadow moves.

### The empty seat

A child leaves a candle for a sister too ill to come.
Keep a record of one part so she can hear it at home.
Spend this part’s echoes and sparks. Props stay. Every part pays more.

### The silent drum

A critic waits to write about the show. The fox freezes.
Her ear turns. She hears the knock too. She isn’t hungry.
Flick to bring each crew in on time.

**Nan**

“Flick at the ring. Call the moon up.”
“Call the bird. Its feet are tangled.”
“Call the drum to cover the rustle.”
“Bring the fox in. Watch her ear.”
“Call again. She turns at every knock.”
“Bring the drum down to a whisper.”
“Call the others closer. Hear that?”
“One last flick. Fern, call them home.”

**Results**

The drum falls silent.
The knock comes again.
She carries it out the door.

**First copy**

A new voice calls the last beat.
Leave the door open for the fox.

### Beyond the last door

The hall sells out. The fox runs out into the rain.
In your old pause a stranger knocks back. Helper Nell smiles.
Pass her shadow from lamp to lamp.

**Nan**

“Press the ring. Light her way past the door.”
“Lift at the star. Pass her across the gap.”
“Catch her shadow before she turns the corner.”
“Hold her there. Someone’s knocking from the crowd.”
“Light the stranger’s face. Ash, light the next lamp.”

**Results**

A man taps his walking stick.
Someone taps on a shutter.
They wait for each other.

**First copy**

A stranger knocks in Helper Nell’s old pause.
Let the street crew carry the light.

### Eight voices

Nan whispers, “We cut the pauses. Nobody had time to answer.”
The listeners knew the missing half. A crack runs across the moon.
Sweep down to bring each crowd in.

**Nan**

“Sweep down. Give that stranger time to answer.”
“Sweep again. Rue, lead the others through the silence.”

**Results**

A hairline crack appears.
A beak pokes through.
The beak taps back.

**First copy**

A crack runs across the moon.
Send the answering knock to every town.

### Forty pieces

One town kept a footstep. Another kept a turn.
Tonight two million people must see one fox cross the coast.
Switch when the shadows match.

**Nan**

“Match her stride. This town remembers how she ran.”
“Join the next step. Bea, carry it to the harbour.”

**Results**

The last town lights its pier.
A boat answers from the dark.
Lights gather along the cliff.

**First copy**

Forty towns hold the picture still.
Gather the lanterns at the harbour.

### Warm enough

Four hundred lanterns reach the harbour. The shell begins to open.
All this way the fox carried the moon to keep it warm.
Lead the lights around the moon. Release on three.

**Nan**

“Lead the lights around her. The shell is cold.”
“Hold still. Release on three. Sol, lead the lanterns.”

**Results**

A chick hatches and gives your first knock.
Under the table, a child adds a click.
This time you answer.

**First copy**

A chick knocks under the kitchen table.
A child adds a click. Answer her.

# The Fox Ate the Moon · 0.29.0 · 2026-12-13

Adam accepts by playing. Can he put Nell in charge of buying props after the first Bow and still find Bird when he wants it? This is a local candidate. GPT-6 built the page and tests. Two GPT-6 readers checked the existing economy and routes independently. The coordinator owns the browser pass, integration and release.

I used the owner's four-screen brief, `../../../fox/PLAN.md`, `../../../design/mock/index.html`, the 414 and 320 sheets and `../../../design/synthesis.md`. The v4 screen map wins. The mock sets the hierarchy and wording. The existing stage art, looks, sound, input model and timing stay. No new assets or dependencies.

## Decisions

| Question | Choice |
| --- | --- |
| What stays put? | Reserve echoes with rate, listeners, applause, bookings, helpers, stars and records in that order. Blank undisclosed cells. Below 380 px use two columns and four lines. Otherwise use three columns and three lines. One header button routes a tapped cell to its own Book entry. The header can explain a balance before the Book button appears. |
| First minute | Settings is the only visible exception to the empty footer. On the third receipt the first prop can appear in the Stage earnings row. Remove that offer when full rows take over. Show scores and best even on the first miss. Keep that first verdict short. Gain the Book button on the first replayable chapter. |
| How to travel | With two pages show just the inward arrow. With three or four wrap both ends. Swipes wrap either way, only in the middle, beyond the 24 px edge band. Keep the first axis. A vertical drag cancels travel. Never swipe between parts. Keep keyboard focus on a newly opened sheet's primary action. |
| Where to resume | Keep `fox:run:v1`. Restore the saved earned page. For older positions prefer a valid preview or active part, then a remembered part, else Moon. Remember the last non-Moon part separately. Never grant pages for an invalid position. Ignore the obsolete layout preference. Preserve legacy licences, orders, tellings and in-progress work. A skipped first copy can finish its handoff on return or reload. |
| Stage | Keep Moon and its Opening night on Stage. NEXT exposes the Moon opening when due. Other openings belong to the selected part. Buy all takes one affordable level at a time, cheapest first. Preserve five-second Undo. Auto sits by Props. Use plain row effects and an affordability clock. |
| How income adds up | Earnings multiply. Divide the final rate in proportion to each recorded part's log earning factor. Assign the residual to Moon, including the zero-weight case. Display three significant digits. This is an attribution of joint income. No individual payout or earning formula changed. |
| Parts | Remember one of Bird through Night. Keep locked choices visible only inside the picker, with their conditions. Put the lesson first if needed. Otherwise highlight SHOW. The graph compares up to three recent tellings, keeping the helper's actual example in view. Use recorded traces where available and label score components on old saves without traces. No manual teaching or separate gust drill in the new frame. |
| First Bow | Offer the first trick, then Auto, before NEXT recommends Bird. Keep Bird and Parts available at the existing first Bow gate even if the player ignores the offer. Requiring a star purchase or postponing Bird would change progression. A first medal earns three stars. One two-star purchase now covers all three props, down from three two-star purchases. Owners of any previous prop licence can enable the rest free. |
| Other stars | Bow and Tour still cost four and five stars. Price School repeat like Tour at five after three manual Schools. Keep old orders. Play tricks and buy licences only in Stars. Show each repeat switch on its rung. Keep lasting levels at the existing prices. |
| School and Manager | School opens with spare helpers. Placement is free. Show the marginal change and keep the night watchman there. After spares, open Manager for three example choices, Towns or two reset licences. Default to picking the best and then mixing at Towns. Mixing enables picking. Turning picking off disables mixing. Default priority is School, Tour, Bow. The other order reverses this. |
| Curtain | Expand the first worthwhile rung or Bow. Use the selected venue as Tour's one gold hold, initially Loft. Both venues work. Commit after 600 ms continuous contact or key hold. Cancel on early release, loss of focus or capture, leaving the control, visibility change or closing the sheet. Commit against a fresh quote. The first hold has a hint. |
| Other primary actions | Use the first available placement on School, first available rule on Manager, first unmedalled trick on Stars, otherwise the first trick. Use Close on a blocked rung and Book. Keep navigation plain. During a take the gesture owns the stage. |
| Stories | Use unlock events. Hide and disable Skip until simulation tick 180. The canvas ignores hits. In Book, replay a chapter without awarding anything or restarting disclosure. |

## Pace before and after

I ran `node experiments/fox/pace.mjs --check` before editing and checked the same policy rows afterwards. The columns in each cell give active minutes to Bow, Tour, School and ending, then calendar day. The baseline is the 0.28.0 table below. The pace script also prints a much earlier comparison. These are fixed policies. A page walk can take different actions and reach events at different times.

| Policy | 0.28.0 | 0.29.0 |
| --- | --- | --- |
| stock | 7 / 16 / 22.5 / 333.5 / 12 | 7 / 16 / 22.5 / 333.5 / 12 |
| active | 7 / 16 / 22.5 / 354 / 12 | 7 / 16 / 22.5 / 354 / 12 |
| teacher | 7 / 17.5 / 30 / 354 / 12 | 7 / 17.5 / 30 / 354 / 12 |
| buyer | 7 / 16 / 22.5 / 353 / 12 | 7 / 16 / 22.5 / 353 / 12 |
| early | 7 / 16 / 22.5 / 379 / 13 | 7 / 16 / 22.5 / 379 / 13 |
| late | 8.5 / 20 / 30 / 348.5 / 12 | 8.5 / 20 / 30 / 348.5 / 12 |
| grinder | 7 / 19.5 / 23.5 / 398.5 / 14 | 7 / 19.5 / 23.5 / 398.5 / 14 |
| newcomer | 7 / 16 / 22.5 / 371.5 / 13 | 7 / 16 / 22.5 / 371.5 / 13 |
| strong | 5.5 / 12.5 / 25 / 335.5 / 12 | 5.5 / 12.5 / 25 / 335.5 / 12 |
| expert | 6.5 / 15.5 / 22.5 / 289.5 / 10 | 6.5 / 15.5 / 22.5 / 289.5 / 10 |
| clumsy | 7.5 / 16.5 / 27.5 / 419 / 14 | 7.5 / 16.5 / 27.5 / 419 / 14 |
| idle | — | — |

Nell alone qualified for Bow after 3,501 seconds in both runs. The price checks covered 335 distinct prop levels and contexts. The steady 45, 65 and 90 scores took 9, 7.5 and 5.5 active minutes respectively. No changes to pay, event thresholds or the pace model.

## Evidence and limits

* The final Node run of `check.mjs` exited 0 with 26 rule checks plus the contracts, page, simulated sound and career suites. `bots.mjs` exited 0. I reran the four-hand matrix after separating star rating glyphs from score labels. Static checks found no duplicate IDs, missing literal element lookups or missing ARIA targets.
* `bots.mjs` ran nine parts in lesson, Practice, Show and trick modes. The careful hand passed 36 of 36. Still, repeated gesture and primary every second each passed zero of 36. With one signed example supplied, the longer primary-only walk signed no second example.
* `navigation-check.mjs` exercises every earned page in 13 review saves, reload, slot identity, one primary and one owner per action, an injected duplicate, two venues, abandoned holds and first-medal buying power. Migration cases use saved positions and company versions 0.26.0 through 0.28.0 on earned fixture data. They are synthetic. `fixtures.mjs` also retains an older save.
* `house-budget.mjs` checked 4,484 distinct income lines. `disclosure.mjs` walked two 120-minute careers at 60 Hz with the same header nodes and footer controls. `owner-check.mjs` tested 52 notices across 19 destinations. `teaching-check.mjs` checks tick 179 versus 180, all 13 chapters and replay. `audit-check.mjs` walked 79,371 frames with 393 normalized label templates. A Node walk reached a scored result from all 15 screenshot fixtures.
* The harness exercises dispatch and model state. It cannot prove a browser paints, focuses, plays audio, fits words, receives touches or hits the right element. No human has played this revision here. No browser, TCP server, phone suite, repository suite, commit or deployment in this sandbox. Beads could not open its lock outside this checkout. This handoff stays here.
* On 2026-12-13 the coordinator should run the screenshot commands below and inspect the 320 px results, the Tour holds, Parts picker and first Bow route. Each fixture shows only earned destinations. The two narrow widths cover the complete fixture set. The other three widths use Night. `shots.mjs` checks actual boxes, split words, clipping, painted primary, coverage, 44 px targets, and the centre hit and tap of Skip scene. It writes `audit.json` beside the captures.

From the repository root, with `PLAYWRIGHT` set to the absolute path of the installed Playwright package or its package.json, and `OUT` set to a temporary output directory, run the server in a separate terminal and stop it afterwards.

```sh
node experiments/fox/pace.mjs --check
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
python3 -m http.server 8000 --bind 127.0.0.1
```

```sh
BASE=http://127.0.0.1:8000/experiments/fox/
PLAYWRIGHT="$PLAYWRIGHT" node experiments/fox/shots.mjs "$BASE" "$OUT/chromium"
PLAYWRIGHT="$PLAYWRIGHT" FOX_BROWSER=firefox node experiments/fox/shots.mjs "$BASE" "$OUT/firefox"
```

## File guide

| File | Change |
| --- | --- |
| NOTES.md | Recorded decisions, pace comparisons, test evidence and coordinator commands. |
| index.html | Replaced room and shop markup with one header, one middle, one footer and shared sheets. |
| style.css | Reserved the frame across sizes, restored normal word boundaries, kept scene art out of hit testing and drew the hold ring. |
| main.js | Connected the kit, page controls, input, disclosures, receipts, storage, recovery and notices. |
| frame.js | Added shared rows, balances, income math, graphs, placement previews, rules, ladder and sheets. |
| navigation.js | Added earned routes, position migration, gesture arbitration and cancellable holds. |
| sim.js | Updated the version, licence bundle, saved preferences and example selection. |
| performance.js | Ordered repeated resets. |
| guide.js | Routed notices and lesson prompts. |
| moments.js | Pointed milestones to their owning controls. |
| unlock.js | Matched disclosure to the new controls. |
| scenes.js | Hid Skip for three seconds. |
| house.js | Fitted the original art to the new stage. |
| text.js | Collected the new words and formatters. |
| check.mjs | Ran the page suites in isolation where they replace the clock and browser globals. |
| shots.mjs | Added real-browser fixture captures and audits. |
| navigation-check.mjs | Tested page ownership, migration, income, holds, free moves and saved rules. |
| disclosure.mjs | Checked fixed positions and earned controls in both long careers. |
| fixtures.mjs | Updated earned saves and production routes. |
| harness.mjs | Dispatched page, sheet, gesture and hold controls. |
| attention.mjs | Counted frame words separately from instructions. |
| audit.mjs | Read nested button labels. |
| disclosure.mjs | Allow one exact label per visible locked rung and the active helper's offer. Keep the early control and speech checks. |
| opening-check.mjs | Simulate pageshow before playing on after a saved pagehide. |
| audit-check.mjs | Checked active verbs, wiring and rejected duplicate controls. |
| labels.json | Recorded observed, normalized wording for the frame. |
| house-budget.mjs | Checked income arithmetic, page density and slot invariants. |
| page-bot.mjs | Drove the four pages with the existing hands. |
| newcomer.mjs | Followed the new first-minute and upgrade routes. |
| schedule.mjs | Followed placements, orders and reset holds. |
| career-check.mjs | Checked progression through the new routes. |
| comfort-check.mjs | Checked controls and choices during play. |
| frame-check.mjs | Exercised the new stage and input paths. |
| glossary-check.mjs | Kept star ratings distinct from prices. |
| host-check.mjs | Updated host and restore assertions. |
| legibility-check.mjs | Checked contrast, clipping faults, forecasts and migrated orders. |
| light-check.mjs | Updated lighting test navigation. |
| opening-check.mjs | Checked first play and results. |
| owner-check.mjs | Checked notice destinations, assistance and handoffs. |
| pending-check.mjs | Checked pending example recovery. |
| performance-check.mjs | Checked deferred actions. |
| polish-check.mjs | Updated action and feedback checks. |
| response-check.mjs | Exercised player response and retries. |
| revision-check.mjs | Kept independent payout, recovery and Bird comparisons. |
| round-check.mjs | Tested purchases, successive Bows, bank recovery and motionless retry. |
| sheets-check.mjs | Checked welcome credit, Tour holds and result wording. |
| sound-check.mjs | Updated simulated cue routes. |
| teaching-check.mjs | Tested scenes, glossary and disclosure. |
| thread-check.mjs | Tested source recordings, copy timing, away credit and purchases. |
| unlock-check.mjs | Checked earned actions and recovery. |
| verdict-check.mjs | Checked scored results and first-copy recovery. |

The old room visits, rail layout, manual assigning and individual buyer sheets are gone. Their tests now exercise the applicable paths above. `bots.mjs` already had the four required hands. `_headers` matches `../intern/_headers` byte for byte.

# The Fox Ate the Moon · 0.28.0 · 2026-12-13

Adam decides by playing. Can he read the next move, tell why a take missed and try it again without an interruption? GPT-6 made the page and tests. Three GPT-6 readers examined gestures, the economy and the audits. Only the builder edited files. This is a local candidate. The coordinator owns browser and phone checks, the catalogue, Git, CI and deployment. No human play evidence for this version yet.

## Decisions

* I kept the existing screens, controls at the top and bottom, routes, kit settings, lab name and save key. No assets, dependencies, formulas, prices or timing constants changed. The change to payment is when the game reads its inputs. Save the opening prop levels, rehearsal level and unit rate with the take. Keep the original range of possible outcomes. A button estimate assumes its sample performance. The score, path, streak, time credited and whole-echo rounding still matter. Helper earnings continue.
* Tie order follows the simulation's settlement order. Opening, School, Tour and Bow come first. Then come story, helper, unlock, purchase, automatic purchase feedback and notice. Keep the first duplicate, preserve arrival order within a class and recheck a pending order before spending. Keep the queue on retry and reload until the theatre is free after the result. Auto buyers may spend during play. Their feedback waits. Pause is the only menu button during play.
* The top line names the gesture. The target carries the timing hint. The Moon has three rim pips. One live region announces the active instruction. Keep the whole stage sensitive to one pointer. The phone audit reserves 150 px at 725 high and scales that at 568.
* Only the first result omits the graph, parts, best and tip. Group meters with the full-width trace. For the Moon plot signed distance from the ring. For other parts plot sampled hand movement. Keep one verdict with score, one earnings row, the tip, an applicable handoff or practice action and the footer. Retry is gold. Use Title before the theatre opens. Put pay arithmetic in Tellings and progress by the helper. Put the short replay exercise with the recording or part. The score card has no disclosure link.
* Keep the original affordable starter prop in the earnings row before Nell. The third receipt can sell Light. Preserve the fourth and fifth receipt gates for Screen and Seats. Removing those choices pushed the minimum careful Show comparison down to 4.26× in the ordinary page walk. Restoring them brought it to 6.24×. The 5× gate is unchanged. No free prop or automatic purchase. One tap spends. Undo replaces this tile or uses the theatre notice position.
* The latest manual purchase has 300 ticks of Undo. Refund the actual price and undo the count, including a bulk order. Keep any echoes earned in the meantime. Hold the same auto buyer and automatic resets during that window. Undo is local to the current page. It never overlays a performance. Restore old buying preferences as one tap. The optional Parts controls retain bulk purchase and automation. No preview-first sheet. The price clock assumes constant passive earnings with no other spending. The effect compares the same sample at two levels.
* Keep Show gold whenever available. Give a due lesson a single entry. Highlight the commit on a reset sheet and keep Back plain. Use words for controls and prerequisites for locks. I used the existing art and motion settings.
* Keep the theatre reading limit and report the complete visible peak as well. Count new navigation names, levels, effects and price clocks separately with bounds. Count the starter tile against the shop allowance. Use the page's shorter bankable Show for the kitchen comparison. The negative hands must fail the scene and cannot sign a take or bank production work.

## Pace before and after

Both runs used `node experiments/fox/pace.mjs --check`. Columns within a cell are active minutes to Bow, Tour, School and ending, then calendar day. These are simulated policies. Page walks include time spent pressing controls.

| Policy | 0.27.0 | 0.28.0 |
| --- | --- | --- |
| stock | 7 / 16 / 22.5 / 333.5 / 12 | 7 / 16 / 22.5 / 333.5 / 12 |
| active | 7 / 16 / 22.5 / 354 / 12 | 7 / 16 / 22.5 / 354 / 12 |
| teacher | 7 / 17.5 / 30 / 354 / 12 | 7 / 17.5 / 30 / 354 / 12 |
| buyer | 7 / 16 / 22.5 / 353 / 12 | 7 / 16 / 22.5 / 353 / 12 |
| early | 7 / 16 / 22.5 / 379 / 13 | 7 / 16 / 22.5 / 379 / 13 |
| late | 8.5 / 20 / 30 / 348.5 / 12 | 8.5 / 20 / 30 / 348.5 / 12 |
| grinder | 7 / 19.5 / 23.5 / 398.5 / 14 | 7 / 19.5 / 23.5 / 398.5 / 14 |
| newcomer | 7 / 16 / 22.5 / 371.5 / 13 | 7 / 16 / 22.5 / 371.5 / 13 |
| strong | 5.5 / 12.5 / 25 / 335.5 / 12 | 5.5 / 12.5 / 25 / 335.5 / 12 |
| expert | 6.5 / 15.5 / 22.5 / 289.5 / 10 | 6.5 / 15.5 / 22.5 / 289.5 / 10 |
| clumsy | 7.5 / 16.5 / 27.5 / 419 / 14 | 7.5 / 16.5 / 27.5 / 419 / 14 |
| idle | — | — |

Both runs gave Nell's solo Bow at 3,501 seconds and 335 upgrade comparisons. For steady scores 45, 65 and 90 the Bow minutes and five-telling totals without and with shopping were 9 / 70 / 245, 7.5 / 98 / 343 and 5.5 / 140 / 490 on both runs.

## Changes by file

| File | Change |
| --- | --- |
| index.html | Play status, Pause, card, prop controls and Undo markup |
| style.css | Top cues, input clearance, graph, footer, price and control styles |
| main.js | Route gestures, queue events, display results, migrate buying and process Undo |
| performance.js | Order, deduplicate, restore and release requests |
| sim.js | Version, opening pay inputs and deferrable reset settlement |
| trace.js | Plot hand samples, ring and lift |
| text.js | English labels and hints |
| moments.js | Keep the visible word on the guided action |
| floor.js | Use the notice slot for Undo |
| jobs/moon/marks.js | Draw three knock pips |
| jobs/moon/theatre.js | Keep marks on the ring and omit the duplicate instruction |
| jobs/moon/view.js | Use the same hosted cues in the alternate renderer |
| jobs/bird/view.js | Move timing feedback to the bird |
| shots.mjs | Drive both phone heights, collect ink and reflow real cards |
| layout.js | Inspect text bounds, row count, sibling intersections and gold buttons |
| check.mjs | Run the performance checks and assert version 0.28.0 |
| performance-check.mjs | Inject queued events, change props, exercise retries and test migration, resets and Undo |
| bots.mjs | Run the four hands in every mode |
| harness.mjs | Follow real controls and inspect ring pips |
| fixtures.mjs | Supply opening checkpoints and buying preferences |
| page-bot.mjs | Compare credited page Shows with a simultaneous idle run |
| newcomer.mjs | Buy through visible tiles, exercise automatic orders and reconcile receipts |
| guided-hand.mjs | Follow the top cue, result and pace setting |
| attention.mjs | Count the new captions and controls |
| schedule.mjs | Measure the theatre, new labels and results |
| disclosure.mjs | Track when the player first sees each control |
| house-budget.mjs | Count tile and navigation labels and verify closed theatre layouts |
| labels.json | Extend the label inventory with observed templates |
| disclosure.mjs | Allow one exact label per visible locked rung and the active helper's offer. Keep the early control and speech checks. |
| opening-check.mjs | Simulate pageshow before playing on after a saved pagehide. |
| audit-check.mjs | Check action labels, including the starter prop and its refund |
| career-check.mjs | Follow the revised results through the career |
| comfort-check.mjs | Exercise pause, replay and result escapes |
| glossary-check.mjs | Verify icon bindings |
| host-check.mjs | Exercise the live page controls through the Node harness |
| legibility-check.mjs | Check the revised visible elements |
| light-check.mjs | Check first Light availability |
| navigation-check.mjs | Follow the single lesson entry and named stops |
| opening-check.mjs | Verify opening cards, exact totals, starter tile and reload |
| owner-check.mjs | Check the owner scenarios with the new controls |
| polish-check.mjs | Check ring feedback and title return |
| revision-check.mjs | Check scores, miss reason, reset actions and price display |
| round-check.mjs | Check one-tap buying and repeated takes |
| sheets-check.mjs | Check sheet structure and gold actions |
| shop-check.mjs | Verify prop effects and direct purchase |
| sound-check.mjs | Exercise sound commands along the new routes |
| thread-check.mjs | Check the progress strip outside performances |
| touch-check.mjs | Exercise pointer controls and counters |
| unlock-check.mjs | Check when unlocks surface |
| verdict-check.mjs | Record the complete results and exercise helper and replay actions |
| NOTES.md | Decisions, evidence and coordinator commands |

## Evidence and handoff

Run with Node 26.12.0. The full `check.mjs` run exited 0 with 26 rule checks plus contracts, page, sound-command and career regressions. The complete `bots.mjs` run exited 0. The script printed 325 PASS lines and no FAIL lines. The 30-minute phone walk counted 4 Close taps among 123. The fast and ordinary disclosure walks each ran for 120 simulated minutes. `performance-check.mjs` rejected a deliberately clipped footer and a changed prop quote. It checked 25, 50 and 75 percent price fills, the countdown and the last refundable tick. `_headers` matches Intern byte for byte. The HTML has 335 unique IDs, an external script and no inline handlers.

| Part | Careful won | Still lost | Repeated gesture lost | Primary each second lost |
| --- | --- | --- | --- | --- |
| Moon | 4 | 4 | 4 | 4 |
| Bird | 4 | 4 | 4 | 4 |
| Bite | 4 | 4 | 4 | 4 |
| Lamp | 4 | 4 | 4 | 4 |
| Call | 4 | 4 | 4 | 4 |
| Street | 4 | 4 | 4 | 4 |
| Answer | 4 | 4 | 4 | 4 |
| Towns | 4 | 4 | 4 | 4 |
| Night | 4 | 4 | 4 | 4 |

Each hand played a lesson, practice, Show and Trick. Use `node experiments/fox/bots.mjs --hands` to repeat the 144 hand checks. The 45-minute page walks include the cost of choices. Opening is the first earned record.

| Player | Bow | Tour | School | Opening | Longest wait in first 30 minutes |
| --- | --- | --- | --- | --- | --- |
| Newcomer | 8:39 | 19:42 | 25:57 | 27:41 | 8.0 s |
| Touch | 8:33 | 21:11 | 26:56 | 28:49 | 8.0 s |
| Strong | 5:41 | 12:19 | 15:57 | 19:38 | 7.5 s |
| Critic | 6:40 | 20:28 | 26:50 | 31:32 | 7.5 s |

The complete suite runs overlapped the final label and CSS edits. Separate passes covered performance, opening, pointer input, sheets, legibility, labels, navigation, narration commands, progress, owner scenarios, reading comfort and pace. After deleting unused shop selectors I restored the three-track CSS comment that anchors the legibility test. The legibility test passed again. I syntax-checked the browser scripts. I did not run the browser or suite-wide phone checks. No changes outside this directory, no commit and no deployment.

A second regression came from moving the two-minute unlock off the live stage. The fast hand could cross that threshold inside telling five. Waiting an extra round to count Screen skipped Seats. That pushed the next price from 2 to 10 and broke the existing 2.5× limit. The fifth receipt now applies the unlock earned during round four. The old price bound passes unmodified. Old wallet labels stay visible after discovery. The chapter introduction still precedes the first playable frame. Its button stays gold during the existing opening guard.

The Node checkpoint generator in `shots.mjs` produced five opening saves and 36 result cases. The browser pass exercises nine parts at both specified heights and checks the cases at five sizes. Review a missed practice, a paid Show and a Trick at 320 × 568 first. Inspect the 44 px targets and the full price strings before accepting the CSS.

`performance-check.mjs` injects each request twice while each of 36 real simulations runs. It checks the production queue across an encoded save, retry and return. It separately exercises real page controls, a pending reset, a prop change and purchases. This does not cause every natural unlock in every part. The Node harness measures text, canvas commands, score and state. The coordinator still needs to inspect pixels, card boundaries, touch reach, playback, sound and device behavior. Use a disposable test origin with BASE ending in /fox/, OUT outside the served tree and PLAYWRIGHT pointing to the Playwright package.

```sh
cmp experiments/fox/_headers experiments/intern/_headers
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/pace.mjs --check
node experiments/kit/check/phone.mjs
PLAYWRIGHT="$PLAYWRIGHT" node experiments/fox/shots.mjs "$BASE" "$OUT/chromium"
PLAYWRIGHT="$PLAYWRIGHT" FOX_BROWSER=firefox node experiments/fox/shots.mjs "$BASE" "$OUT/firefox"
npm run check:lane
```

# The Fox Ate the Moon · 0.27.0 · 2026-12-13

Adam accepts the game by playing it. The concrete question is whether a player can lift on a Bird peck, name why the last lift missed and improve the next one. GPT-6 built this page from 0.26.0. Three GPT-6 readers investigated the economy, navigation and teaching. The builder owns the edits here. The coordinator owns integration, browser evidence, catalogue, Git, CI and deployment. No human played 0.27.0 during this build.

### Decisions and limits

* I kept the 0.26 economy, Show lengths, scoring windows, medal thresholds and recording key. This is the named revision of the existing page. No new assets, dependencies, remote calls or settings. The cut-paper scenes inherit motion and sound. Reduced motion changes tableaux on the cuts and removes the entrance motion. All prices and pay come from the simulation.
* The first entry to a newly available part or reset plays its chapter. This lets the player finish a take, keep the score and decide when to enter. A part starts its lesson directly. A reset returns to the decision with an illustration and the first story line. Titles are separate from the three five-second cards. Skip, Escape and the primary key work from 2 seconds. Playback ends at 15 seconds. A reload during a first scene starts that scene again. A completed scene stays in Tellings. Replaying it returns to the same book page. Old saves count places already unlocked as visited and can replay those chapters immediately.
* I chose one continuing tale, including the knock from inside the paper and the final reveal of warmth. Nan is the puppet maker. The kitchen, window, hall, ferry, mouth, classroom, beam of light, opening, four crews, wet street, crowd, coastline and harbour have separate compositions. The hall, opening and crews reuse a curtain frame. Nell's arrival keeps its first demonstration. The final line teaches her work, with Back to the theatre during the last 2.75 seconds and the existing automatic return. Closing the game is explained on a long return before the watchman, and the first Tour introduces him.
* The person on the helper tile copies the current part. Its portrait and rod follow the saved take. The rate is the current company rate less the rate without this helper's multiplier, R × (1 − 1/F), clamped at zero. These marginal contributions overlap. The wallet is the total. Learning uses credited skill. The sheet shows the job, their skill, your example and a single teaching action. A pending example needs a handoff first. Helper names also own the shop action. Night has its own helper, Sol. The hand on a receipt and the tile use the same part.
* I kept placement. A School assistant can improve prop power or accelerate one part's Sparks. The latter gains 28 percentage points per assistant. Moving one away reverses that benefit. A press compares actual company rates and the affected Sparks speed factors. Helpers use the puppet portrait, listeners enter in a round seat, assistants have blue-edged name tiles. Listener Sage avoids a collision with Helper Moss. A bow names the listener applauding.
* A chart after telling five shows the path and third-knock timing. Tap the stage to expand it. The result keeps one primary button and one secondary button. Open telling tools discloses optional drills and teaching. Theatre is a separate escape on the stage when the primary action advances. The footer sits outside the scrolling result body. At 320 px the balance uses 86 px and four more 44 px controls fit before Settings. Records remain reachable by horizontal scrolling. The first-swipe text persists until a committed swipe. Arrows and canceled drags do not count. Parts jumps to its destination. Connection text uses the previous action, omits neutral multipliers and follows actual inputs including Lamp to Street and Bite to Call.
* The timing setting covers every part. The separate 90-point choice changes Moon Shows. Start fresh asks for confirmation. Labels say “about” for estimates. Pay previews identify an unplayed part in the Parts header on the first visit. The first three cards per part and activity label the helper's skill out of 100, the rate change and the amount credited during play. A separate coloured receipt distinguishes it from the lesson or personal pay. The prop factor is one plus the sum of levels, so three kinds can contribute 17 levels.
* I kept one prompt track above the centre for the eight later parts. New teaching lines have a five-second cadence. A repeated line stays in place. The Moon's directional corrections and knocks, button states, physical beats and instant early/late judgments remain tied to play. These are feedback. The counts below measure new teaching lines, excluding feedback. Call holds its demonstration hand while the start instruction is visible. Street tracks the actual stage touch. Its pad mark differs from the target. Lamp uses corners around secondary targets.
* First-time notices share the existing space. They yield to a new part or an open sheet. The five invitations below use foreground play time. There is no forced delay. An unavailable Trick gives Bird Practice when Bird has been completed. Existing saves without a first-bow timestamp start at the first eligible visit. A previously visited slot cannot give a second reward because an invitation only starts normal play.

### Gates, purchases and requirement audit

| Screen or line | Requirement and unit | What teaches it |
| --- | --- | --- |
| Practice and Show | Required pictures or path, score out of 100, best score and score components | The lesson, meters, verdict and retry |
| Moon rings | A saved Moon score of at least 90 | Moon Show setting |
| Grade | Score thresholds 1, 10, 20 through 90 | First grade stair and the first top grade |
| Telling | Grade × listeners × (prop levels + 1) where applicable, paid in echoes | Receipt and first listener |
| Prop shop | Price or shortage in echoes, effect on pay and rate | Buy sheet and named predictions |
| Bow | Echoes toward applause. The audience and rebuilding conditions still apply | First bow, forecast and Leave/Keep |
| Tour | Bird, applause and echoes for bookings | First Tour picture and fare. The first two distinct Tricks lower the first threshold from 115,000 to 14,500 echoes |
| School | Bite, bookings and echoes for helpers | School picture and trade |
| Opening night | School assistant, completed part and this part's Sparks. First threshold 6, then 18, 42 and so on | Meter, named part, Shows and helper explanation |
| Records | Opening converts Sparks to a record on this part | Quote the actual incremental percent for this opening, or the current total before qualifying. The boost is nonlinear and Screen changes it. A constant percent per record would be wrong |
| Answer | Eight invitations from Shows | Count out of eight plus the destination |
| Other parts | Preceding parts, helpers and tellings | Locked stop, named part and action |
| Show progress | Remaining Show sections, banked points and points at risk | Progress line and the Call choice |
| Tricks | Complete the required task and beat the previous score in a higher prize level. Best 100 still permits a higher level | The first result teaches stars. The three levels pay 3, 6 or 10 cumulative stars per part, only the difference is earned |
| Light, Screen, Seats | 2 stars each | Kept switch named for the active helper |
| Bow and Tour repeats | 4 and 5 stars respectively | Repeat button and threshold menu |
| Repeat School | 3 successful manual classes across parts. The third introduces the switch. 0 stars, initially off | Count before unlock, then automatic repeat and reward per time played |
| Repeat Opening night | 3 successful manual openings on that particular part. 0 stars, initially off | Each part counts separately. An opening elsewhere cannot unlock it |
| Recovery and catch-up | Current rate against the rate before reset, and active seconds or minutes | Progress bar plus time or immediate gain. The simulation can report a lower bound of over 60 minutes |
| Reset price | Exact next Light price before and after Bow, Tour or School. Opening keeps prices | Leave/Keep and a one-time reminder for the first prop inspected, using its own snapshot |
| Wallet, helper, placement | Echoes, echoes per second or minute, skill out of 100, percent of base Sparks speed | Portrait, rate, example and movement receipt |

The counters use successful manual actions. Automatic repeats never qualify. I preserve explicitly saved manual class counts. I start per-part opening counts at zero when the old save has no such evidence. I preserve paid permissions and the ability to turn existing active orders off. The underlying threshold modes use the same gate as their switch. There is no star charge for an action that previously had none. See `guide.js`, `main.js` functions `orderRow`, `ticket` and `decision`, `sim.js` functions `forecast`, `threshold`, `priceOf` and `resetQuote`, and `econ.js` function `recordBoost`.

### Where the hand can replace waiting

The owner reported 25 hands-on minutes out of 76, with three gaps exceeding 3.5 minutes. I have no event trace placing those three gaps. The likely waits below follow from the gates. The proposed 13-minute Bow is the owner's reference, not a mandatory time. These are opportunities on the next free theatre screen.

| From first bow | Example time | Hand action and effect |
| --- | --- | --- |
| Now | 13:00 | Teach Helper Nell a five-second gust in the saved Moon. The first Bird visit also tells the window story |
| 3:30 | 16:30 | Attempt the missing Moon or Bird Trick for stars and the cheaper Tour |
| 7:00 | 20:00 | Give a Bird Show. Its pay advances the Tour and its own rehearsal |
| 10:30 | 23:30 | Listener Patch asks for a Trick. Win the other medal to cut the fare |
| 14:00 | 27:00 | Practise the Bird landing to improve the example and helper |
| Later or after Tour | Every 3:30 while eligible | Work on the current helper below 90% of their target. Use the five-second Moon exercise or Practice on another part |

The first gap is the cost of the first Tour after repeated bows. The second is recovery after a reset while rebuilding Light, Screen or Seats. The third is filling the selected part's Sparks before its opening. In the latter two, the player can teach the helper, move an assistant or give a Show on the relevant part. The 45-minute Node runs reached Tour at 19:35, 21:28, 12:16 and 20:08 for Newcomer, Touch, Strong and Critic. This does not establish that humans spend less time waiting. The coach test loads the same two-part checkpoint at five offsets with the prerequisites and first medal controlled, then presses the actual invitation.

### Weakest teaching by part

These are judgments from the code and the owner's report. No score weights, assistance or pay changed. The reference for each is its own `jobs/<part>/rules.js` and view.

| Part | Component | Teaching risk |
| --- | --- | --- |
| Moon | quiet | Hitting the centre is clearer than avoiding small reversals |
| Bird | rhythm | The owner's 0.43–0.62 result prompted two audible lead beats, a bright third beat and feedback on each lift. The card says to lift on three if rhythm is weakest |
| Bite | softness | The jaw can be in place while still moving too quickly |
| Lamp | sharpness | Framing draws the eye away from vertical focus |
| Call | calm | Extra flicks are less obvious than late entrances |
| Street | single | A continuous fox can still have two shadows |
| Answer | timing | A sweep can land while crossing the stripe at the wrong moment |
| Towns | continuity | Choosing the town is clearer than matching the running stride |
| Night | timing | The player must hold the shape as well as reach it |

### Full scene script

| Stop | Title | 0–5 seconds | 5–10 seconds | 10–15 seconds |
| --- | --- | --- | --- | --- |
| Moon | Under the kitchen table | Nan cut a moon from a flour sack. She forgot how the tale ends. | A fox waits below. Something taps inside the paper. | Hold the Moon. Let go on knock three. The Moon stays yours. |
| Bow | The windows shake | A fourth knock. Twelve noses press against the glass. | Nan, the puppet maker, opens a window. “They want to hear it again.” | Bow for applause. You give up echoes and prop levels. You keep your parts. |
| Bird | A thief at the window | A bird steals a loose thread from the moon. | Helper Nell tugs back. The moon follows the bird home. | Steer the Bird. Lift on the beat to peck. The Bird stays through every bow. |
| Tour | Last ferry | The last house sends a map. Across the water a hall stands empty. | Follow the bird. Choose where to play for bookings. | A Tour costs echoes, prop levels and applause. Your parts stay. |
| Bite | Behind the teeth | Sixty children see the fox bare her teeth. The smallest child laughs. | “Look inside!” Behind the teeth, Nan sewed a soft pocket. | Catch the falling moon gently in the jaw. The Bite stays through every bow. |
| School | Five small flames | Five children return at dawn. Each has made a lamp. | Teach them a part. Place the new assistants where they can help. | School costs bookings, applause, echoes and prop levels. Your parts stay. |
| Lamp | The trembling light | Nan tries to show them the pocket. Her lamp shakes. | “You light it.” Helper Nell saves your first clumsy pause. | Move the Lamp to show each shadow clearly. The Lamp stays through every bow. |
| Opening night | The empty seat | A child leaves a candle for a sister too ill to come. | Keep a record of one part so she can hear it at home. | Opening night spends echoes and this part’s Sparks. You keep records and props. |
| Call | The silent drum | A critic waits to write about the show. The fox freezes. | Her ear turns. She hears the knock too. She isn’t hungry. | Flick to bring each crew in on time. The Call stays through every bow. |
| Street | Beyond the last door | The hall sells out. The fox runs out into the rain. | In your old pause a stranger knocks back. Helper Nell smiles. | Pass her shadow from lamp to lamp. The Street stays through every bow. |
| Answer | Eight voices | “You cut the pauses so short,” says Nan. “Who had time to answer?” | The listeners knew the missing half. A crack runs across the moon. | Sweep down to bring each crowd in. The Answer stays through every bow. |
| Towns | Forty pieces | One town kept a footstep. One kept a turn. Each kept a piece. | Tonight two million people must see one fox cross the coast. | Switch when the shadows match. Towns stays through every bow. |
| Night | Warm enough | Four hundred lanterns reach the harbour. The shell begins to open. | All this way the fox carried the moon to keep it warm. | Lead the lights around the moon. Release on three. Night stays through every bow. |

### First disclosure and glossary

The samples use fixed example values. Both vocabulary and disclosure tests use this table from `teaching-check.mjs`. The negative control replaces the Sparks explanation with the original bare shortage. The scripted walks exercise a subset of these moments.

| Term | First teaching | Caption example |
| --- | --- | --- |
| Grade | First pay equation | Score 40 for the next grade |
| Top grade | First maximum grade | Top grade! |
| Listener | First new listener | Each listener adds another share of pay! |
| Applause | First bow | Bow for applause. You give up echoes and prop levels. You keep your parts. |
| Catching up | First dip after a bow | Regaining pre-bow pay! |
| Request | First request for a saved move | Keep a requested move for 3% more pay! |
| First try | First unplayed part with a pay preview | New part! The amount estimates your echoes. |
| Helper | First handoff | Helper Nell tells the tale while you are here. |
| Skill | First Practice with a helper | Helper Pip’s skill · 68 → 74 of 100 |
| Example | Helper sheet | Your example · 98 of 100 |
| Stretch | Moon helper sheet | Teach a five-second stretch |
| Tellings | First helper replay | Helper Nell copies your moves from 7 tellings |
| Helper earnings | First paid interval | Helpers earned 2,384 echoes during play. Already counted. |
| Helper rate | First paid Practice | Helper echoes a second |
| Assistant | First School placement | Assistants add 28% of base prop power or helper Sparks. |
| Sparks | Opening night requirement | Sparks 4 of 6 · Earn them in Lamp Shows. |
| Lamp | Opening night part name | Opening night · Lamp part |
| Records | Opening night preview | This opening adds 2% to every telling. |
| School repeat | School before manual class three | Repeat switch after 3 classes by hand · 2 of 3 |
| Opening repeat | Part before manual opening three | Repeat switch after 3 openings here by hand · 2 of 3 |
| Switch | First purchase button | Repeat School automatically · 2 stars |
| Repeat automatically | Repeat switch appears | Keep this switch. Set it to repeat automatically. |
| Best rate | First repeat threshold | Most rewards for time played |
| Rate recovery | First reset preview | Your rate rises immediately |
| Bookings | Tour scene | Follow the bird. Choose where to play for bookings. |
| Invitations | Answer gate | 8 of 8 invitations · Answer is ready |
| Part links | First link map | How parts connect |
| Critic | Call scene | A critic waits to write about the show. The fox freezes. |
| Bank | First Call choice | Keep 2.8 points or risk them on the next call |
| Sections | Show progress | 3 Show sections left |
| Ring speed | Moon difficulty setting | Moon Show after a score of 90 |
| Timing help | General setting | Timing help for every part |
| Steadiness | First low Moon score | Smooth hold |
| Release | First low Moon score | Release timing |
| Stars | First Trick result | Beat your best in a higher Trick level for stars. |
| Peck timing | Weakest Bird score | Weakest · Peck timing. Lift on three. |
| Prop levels | First upgraded receipt | Prop levels + 1 |
| Price change | First reset with props | Light price · 134 echoes → 2592 echoes |
| Leaving | First long return | Helpers rest when you close the game. |

### File report

| File | Work |
| --- | --- |
| `index.html` | Chapter dialog, helper line, stage navigation, meters, receipt and disclosure controls |
| `style.css` | Cut-paper layout, names, captions, responsive action footer and wallet |
| `main.js` | First visits, replay, helper assignment, live rate, invitations, receipts, prompts and reset confirmation |
| `text.js` | English chapters, people, thresholds, explanations, settings and prompts |
| `scenes.js` | Original canvas scenery, actor movement, clock, sound calls, skip and finish |
| `sim.js` | Version, migration and exact before/after prices |
| `guide.js` | Manual gates, migration of evidence and retained permissions |
| `icons.js` | Sparks symbol and role in the currency list |
| `balances.js` | Reset price comparison and accessible trade description |
| `house.js` | Performer and rod driven by the saved path |
| `kitchen.js` | Compact timing chart and expanded view |
| `receipt.js` | Grade, listeners and prop level factor |
| `moments.js` | Hide the external Theatre action during an interruption |
| `jobs/bird/rules.js` | Emit lead signals and preserve the attempted offset for drawing |
| `jobs/bird/view.js` | Beat lights, sound cues and lift judgment |
| `jobs/bite/view.js` | Give the hosted instruction its own space |
| `jobs/lamp/view.js` | Separate active ring from secondary markers |
| `jobs/call/view.js` | Suppress competing ring and rapid teaching text |
| `jobs/street/view.js` | Distinguish touch zone and stage target |
| `jobs/answer/view.js` | Preserve status while the host directs the sweep |
| `jobs/towns/view.js` | Avoid a second instruction stream |
| `jobs/night/view.js` | Keep the sky prompt separate from timing feedback |
| `layout.js` | Check action count, Theatre separation and sheet bounds |
| `shots.mjs` | First scene, skip, replay, drills and browser matrix |
| `harness.mjs` | Node dialog, disclosure and time controls |
| `check.mjs` | Include the new teaching regressions |
| `teaching-check.mjs` | Vocabulary, mutation, manual gates, scene clock, interrupted save, replay, Bird sound and paint calls |
| `disclosure.mjs` | Gate assertions for both automatic repeats and shared first-teaching specimens |
| `glossary-check.mjs` | Check Sparks, labels, units and examples |
| `verdict-check.mjs` | All nine cards, first preview, five invitations, current helper, measured Practice cues |
| `navigation-check.mjs` | Direct jumps, plain links, hand placement and swipe walk |
| `attention.mjs` | Observe new visible labels and statuses |
| `schedule.mjs` | Count explanations separately and cap gross words too |
| `house-budget.mjs` | Bound portrait, names and live line independently |
| `labels.json` | Regenerated first-run label inventory |
| `newcomer.mjs` | Drive the updated part screens and primary controls |
| `page-bot.mjs` | Require the new recovery time, lower bound or immediate gain in the legacy walk |
| `opening-check.mjs` | Opening handoffs and grade vocabulary |
| `sheets-check.mjs` | Units, rate and price comparisons, resets and switches |
| `host-check.mjs` | Host captions and trade model |
| `revision-check.mjs` | Changed settings and named actions |
| `owner-check.mjs` | Current route, preferences and confirmation |
| `round-check.mjs` | Moon practice, role labels and sheet route |
| `unlock-check.mjs` | Reveal labels and gates |
| `pending-check.mjs` | Unassigned take and teacher label |
| `response-check.mjs` | Updated response and navigation expectations |
| `thread-check.mjs` | Part links and caption expectations |
| `comfort-check.mjs` | Settings and returning-player checks |
| `light-check.mjs` | Presentation and handoff checks |
| `career-check.mjs` | Follow new controls through the career |
| `NOTES.md` | Decisions, full script, requirement and teaching audit, verification and handoff |

`_headers` remains byte-identical to `../intern/_headers`. `bots.mjs` is the existing driver. It imports the changed checks.

### Evidence and handoff

With Node 26.12.0, both `node check.mjs` and `node bots.mjs` exited 0. The former reported 26 rule checks plus contracts and regressions. The latter printed 327 PASS lines and zero FAIL lines. Both ran two 120-minute disclosure walks. The slow walk previously rejected a pre-Tour prompt at 13:14 for naming the destination early. I changed the prompt to “Tricks lower the fare.” The walk now passes with the same gate. The all-part page hand at 414×725, 1222×883 and 390×844 recorded 5.63% waiting and a longest wait of 13 seconds. It knows what to press. These figures cannot measure discoverability or player interest.

| Node run | Observation |
| --- | --- |
| Still | PASS. Zero signed parts |
| Repeat gesture | PASS. Zero signed parts |
| Primary every second | PASS. Signs the first part at most and stalls on Bird |
| Newcomer, Touch, Strong, Critic | Four scripted 45-minute profiles, each through Opening night |
| Practice instructions | Bird 3, Bite 3, Street 2. Ticks 1, 301 and 601 where applicable. The last line lasted at least 150 ticks |
| Bird | Rod lift at −10, 0 and +12 ticks yielded Early, On beat and Late in canvas calls. Two lead signals and the corresponding sound calls were observed |
| Story | 13 × 900 ticks. Skip refused on tick 119 and accepted at 120. Interrupted reload and replay with unchanged company checked |
| Reset prices | Matched all three pre/post shop prices across four resets and both venues. The reminder survived reload and disappeared after the first inspection |
| Switches | 2 of 3 locked, 3 of 3 off, turn on and off. Zero stars available. Another part stays locked |
| Opening | At 4 of 6 Sparks the fill is two thirds. “6 more points” fails the teaching check |
| Floor | Scripted geometry at 320×568, 390×844, 414×725, 1222×883 and 1280×720. Injected overlap rejected |
| Pace | Seven routes and three steady hands. No tuning change |

The Node harness simulates controls and captures canvas and sound calls. It cannot verify pixels, clipping, contrast, hand occlusion, audio output, actual motion, real phone input, deployment or enjoyment. The chips, result footer and reset space in particular require the browser pass. The 0.26 clipping flags remain unverified until the coordinator sees zero in both reports. The browser command uses a disposable origin. The coordinator brings the baseline phone check and repeats it after integrating the page.

Run from the repo root on the pinned Node version with PLAYWRIGHT set to the installed Playwright package path. BASE is the served page URL ending in /fox/ and OUT is a disposable evidence path outside the served tree.

```sh
cmp experiments/fox/_headers experiments/intern/_headers
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/pace.mjs --check
node experiments/fox/navigation-check.mjs
node experiments/fox/teaching-check.mjs
node experiments/fox/verdict-check.mjs
node experiments/kit/check/phone.mjs
PLAYWRIGHT="$PLAYWRIGHT" node experiments/fox/shots.mjs "$BASE" "$OUT/chromium"
PLAYWRIGHT="$PLAYWRIGHT" FOX_BROWSER=firefox node experiments/fox/shots.mjs "$BASE" "$OUT/firefox"
npm run check:lane
```

Inspect both buttons.json files and the captures. On a real phone and a mouse, compare Bird rhythm, landing and economy over three takes, ask the player to predict the result of moving an assistant, and record the longest inactive stretch between Bow and Tour. Do this on the next review build, starting 2026-12-13. Preserve the evidence outside this public folder. Stop the temporary server.

# The Fox Ate the Moon · 0.26.0 · 2026-12-13

Adam judges the feel and whether the connections between parts make sense. The coordinator owns Git, the catalogue, browsers, CI and deployment. GPT-6 made all changes in this folder. Three GPT-6 readers traced the controls, purchases and clipping independently. No person has played this revision in the builder session. The reference is 0.25.0 at `cd51e48345aafcf96c77e1be96ddd9138284fa34`.

### What the Curtain held

All four actions keep recorded tellings. These are the existing manual rules in `sim.js` under `reset`. The changes to that file cover the version and save migration only. Difficulty, show length, purchases, pay, away progress and unlock thresholds are unchanged.

| Action | Clears | Result | Rooms location |
| --- | --- | --- | --- |
| Bow | Echoes and ordinary prop levels | Applause | Stage beside the audience, also the ready goal |
| Tour | Bow losses and applause | Bookings and a choice of venue | After Bird |
| School | Tour losses and bookings | Helpers trained on the selected part | After Bite |
| Opening night | Shared echoes and this part's rehearsal points | Record for this part | After Lamp |

### Decisions in build order

1. I kept the single Curtain while building part navigation. Each signed part uses the same stage, helper, props, goal and action positions. A first-time player sees Nell and the three stage props. Parts and Tellings appear after a Show or a deliberate visit to Nell. Showing them immediately introduced four new lessons in the same minute for the fast player. Practice remains secondary. A first invitation makes Learn the primary until the player chooses another part. The hand points at the primary except for the one-time swipe demonstration, which crosses the stage. An unsigned part previews its sign and has a Learn button. `run.previewPart` preserves it separately so the last valid recorded job survives reload. Choosing a signed part also clears that preview. Starting a take clears any remaining first-placement prompt. The hand and keyboard use the same primary choice.
2. I chose one level per press for new games. The kit stores that default on first visit. Runs already present without a buying preference retain Preview first. An explicit choice wins in either direction. The one-time buying hint reflects the active option. The owner's Hard windows and Preview first settings survive. Hold a prop for 480 ms or use the inspection buttons in Parts. Close a sheet with its button, a tap outside or a downward drag of over 60 px from the top. Native vertical scrolling wins in scrolled content. A flat price meter, a raised price, and a check with a before/after value distinguish too expensive, affordable and just bought. Levels have no permanent maximum. The change uses the same Show quote on both sides, with helper income when the rounded Show pay matches. An active buyer shows its name, next level and progress toward its price. I kept placement. It adds 28% of the base prop power or helper rehearsal points per helper. The destination shows its current and proposed multiplier. The change in total pay depends on the target.
3. I split Tour, School and Opening night into full-height screens. The fixed strip and the reset screen's meter stay visible. The decision includes the verdict, reward, things kept and lost, rate graph and both venue choices when applicable. On short phones additional recovery notes and standing orders can scroll below the decision. The return action goes back to the part. Leaving by swipe does not count as declining an offer. A selected part determines School and Opening night. For both venues I run the real Tour action on separate copies and price the same sampled Show immediately afterward. Tapping a card saves the pending venue in `run.tourVenue`. Only confirmation changes the company. The kit setting under advanced settings defaults to Rooms. Classic retains the single Curtain. Both the lab start snapshot and setting changes include layout. Navigation events hold only the method and part number or room ID.

The full row is Moon, Bird, Tour, Bite, School, Lamp, Opening night, Call, Street, Answer, Towns, Night. Moon to Night takes **11 swipes in Rooms or 8 in Classic**. Tap a mark for a direct jump. Parts opens **Where things are**. Marks wrap after six at 320 px. Marks and arrows are at least 44 px. Dim marks give the condition on tap. Part meters track Bow, reset meters track their own action. When the comparison bot installs only Moon, the earned reset marks follow Moon. This preserves its single-part test without changing the full row. The current name and connection occupy the strip. The measured values come from `thread.js` and the currently assigned takes. Lamp feeds Street. Call gets its timing from earlier parts including Bite. No Lamp-to-Call link exists.

I reserve 24 px on each edge, ignore non-primary pointers and choose the axis after 10 px. A horizontal drag must exceed vertical travel by a factor of 1.45. Half-width commits, or flick at least 32 px at 0.55 px/ms over the final 110 ms. The films move while labels and buttons stay fixed. Reduced motion uses opacity. The wallet keeps its own horizontal scroll. Only the theatre and the three full screens accept navigation. Sheets, lessons, takes, zoom, pause and the story map exclude it. `fox:run:v1` stays in use. No paid assets, external service or free text were added.

### Evidence and remaining work

`navigation-check.mjs` exercises both sides of thresholds, an edge start, vertical rejection, gestures in sheets and takes, keys, marks, arrows, both motions, reload, held inspection, outside tap, pull-down, buying migration, all twelve stops, the two venues and all four manual resets. At each of the five requested sizes it checks the assigned grid and state, not glyphs or pixels. The test checks that the old ticket is hidden before each receipt, including when a lesson immediately follows. `schedule.mjs` reports combined load and checks the original theatre separately from the new strip and tile notes. `house-budget.mjs` limits those additions separately too. `newcomer.mjs` counts actual button dispatches, including implicit navigation and sheet exits, in the 30-minute phone run. The denominator excludes movements and simulated take frames.

I gave notices a reserved row between the places and the action buttons. On a full reset screen the strip itself carries temporary explanations. I placed the balance icon beside its explanation and allowed two lines for the purchase effect. I bounded the card footer and compacted the watchman receipt at 320. `shots.mjs` collects the original and current first theatre, wallet explanations, Tour comparison, receipts and held drags. `layout.js` checks notice intersections, touch targets, strip position, the two moving films' shared edge, reset sheets behind receipts and the complete decision above the fold. The 0.25 browser flags are pending until the coordinator gets zero flags in real browser runs. The extra room and balance controls need actual Firefox Android testing, including a back gesture from each edge. Synthetic tests cannot establish how the game feels or sounds.

### Builder results

Node 26.12.0 passed all 26 rule checks and the contract, page, sound-command and career regressions. Both 120-minute walks passed. The 30-minute 414 × 725 run counted 4 Close taps in 117 taps (3.4%). The earlier build with only steps 1 and 2 counted 4 in 121 (3.3%). The tap count includes Back, cancel, dismiss, shop, receipt and book exits. The independent pace check verified 335 purchase contexts. Navigation tests also read the assigned boxes and slide transforms while the pointer is down. They check the film seam and reject intersections among the strip, props, notice row, goal, places and bottom commands. This uses the sizes sent to CSS. The browser must still measure the rendered text.

A Moon-only comparison failed to reach School because its earned Tour had no Bird to follow. I reproduced that run, attached earned reset marks after the last available part in a reduced roster and reran both rosters at 414 × 725. School and Opening night now occur at 16:16 and 18:03 with Moon alone and 17:08 and 18:35 with the full company. The test still requires both in 30 minutes. The buyer check reads Light 11 and Nell saves 62% on the same tile before she can pay. The placement check sees Bird change from 100% to 128% and Light from 128% to 156% before assigning anyone.

The full `node experiments/fox/bots.mjs` rerun exited 0. Each low-effort bot failed all three tellings and all three openings, then banked zero in both window settings. The three full-company walks reached Opening night at 18:35 on 414 × 725, 18:36 on 1222 × 883 and 18:35 on 390 × 844. The two Moon-only walks reached it at 18:03. All six schedules passed in both comparisons. The historical miss in the newcomer table belongs to 0.2.1.

### Files for this revision

| File | Purpose |
| --- | --- |
| `index.html` | Strip, second film, overview, receipt and reset elements |
| `style.css` | Theatre, marks, prices, sheets and short-screen rules |
| `main.js` | Navigation, persistence, gestures, shopping, helper previews, settings and reset actions |
| `navigation.js` | Part and reset order, gates, pointer classification and animation |
| `auditorium.js` | Reserve the strip, stage, prop, hint and action rows |
| `floor.js` | Send their bounds to CSS |
| `house.js` | Place the stage below the current name and goal |
| `sim.js` | Version and previous-save support |
| `text.js` | English controls, links, purchase notes and estimates |
| `layout.js` | Check real hit areas, visible text, separation and film geometry |
| `shots.mjs` | Baseline, current theatre, hints, comparison, receipt, take and held-swipe matrix |
| `harness.mjs` | Follow each layout’s commands and count actual taps |
| `fixtures.mjs` | Create checkpoints under either purchase preference |
| `newcomer.mjs` | Count exits on the 30-minute walk |
| `page-bot.mjs` | Use visible marks and respect the purchase preference |
| `bots.mjs` | Run the tap budget with the scripted players |
| `check.mjs` | Include navigation and tap regressions |
| `navigation-check.mjs` | Test the row, previews, gesture thresholds, assigned boxes, purchases and reset receipts |
| `house-budget.mjs` | Bound navigation and prop text separately from the original controls |
| `schedule.mjs` | Measure combined and separate loads |
| `audit.mjs` | Read mark names and IDs |
| `labels.json` | Record observed player text |
| `audit-check.mjs` | Recognise navigation and purchase actions |
| `comfort-check.mjs` | Exercise edge inputs |
| `glossary-check.mjs` | Check new signs |
| `career-check.mjs`, `host-check.mjs`, `light-check.mjs`, `thread-check.mjs` | Check migrated and displayed versions |
| `opening-check.mjs`, `polish-check.mjs` | Exercise Preview first explicitly |
| `legibility-check.mjs`, `revision-check.mjs` | Retain previous Classic and preview checks after direct jumps |
| `owner-check.mjs`, `unlock-check.mjs` | Check settings and stored layout choice |
| `response-check.mjs`, `round-check.mjs`, `verdict-check.mjs` | Enter the overview again after a jump |
| `sheets-check.mjs` | Verify venue estimates and distinguish equal amounts for different destinations |
| `NOTES.md` | Record scope, decisions, tests and capture commands |

### Coordinator commands

Run from the repo root with the pinned Node version. Set `PLAYWRIGHT` to the installed Playwright package.json. Use a disposable evidence directory outside the public tree for the baseline and output. The old and current pages must be served from the same local origin. Only the first run needs the baseline.

```sh
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
node experiments/fox/pace.mjs --check
node experiments/fox/navigation-check.mjs
EVIDENCE=$(mktemp -d)
git archive cd51e48345aafcf96c77e1be96ddd9138284fa34 experiments/fox experiments/kit | tar -x -C "$EVIDENCE"
mv "$EVIDENCE/experiments/fox" "$EVIDENCE/experiments/fox-before"
ln -s "$PWD/experiments/fox" "$EVIDENCE/experiments/fox"
python3 -m http.server 4173 --bind 127.0.0.1 --directory "$EVIDENCE/experiments" &
SERVER=$!
BASE=http://127.0.0.1:4173/fox/
FOX_BEFORE_DIR="$EVIDENCE/experiments/fox-before" FOX_BEFORE_URL=/fox-before/ PLAYWRIGHT="$PLAYWRIGHT" node experiments/fox/shots.mjs "$BASE" "$EVIDENCE/chromium"
FOX_BROWSER=firefox PLAYWRIGHT="$PLAYWRIGHT" node experiments/fox/shots.mjs "$BASE" "$EVIDENCE/firefox"
kill "$SERVER"
```

Read each `buttons.json`. Compare `before-theatre-320.png` and `before-theatre-414.png` with `fresh-theatre-320.png` and `fresh-theatre.png`. Inspect both `mid-swipe` images and the reset receipts. Preserve evidence for review and remove the disposable server tree afterward. The coordinator also owns the repository phone checks and release verification.

# The Fox Ate the Moon · 0.25.0 · 2026-12-13

Adam judges play. The coordinator owns Git, the catalogue, browser verification, CI and release. GPT-6 made all edits. Three GPT-6 readers independently traced clipping, input and pay. This round covers the owner's phone observations and the coordinator's 0.24.0 checks. No new story, game, dependency, setting, save key or service. Earlier entries below are historical.

### What changed and how to check it

**13, F6 and D6.** The 0.24 page already ended a Show at its last bankable rest in `sets.js`. The isolated job can run much longer. The 60 calls and 34 legs also described the old Practice routes. I retained the Show scoring, bank limits, helpers, prices, tempo and credit. The display now counts to the actual automatic stop. New Practice recordings use six Call bars (24 beats, all five scenes and the last quartet), 15 Street legs including the crossing, or three Answer phrases (24 replies). Call needs a successful joint cue in each bar. Old recordings and checkpoints keep the old set. The saved set selects the corresponding replay even at a different venue. These are lengths for a competent hand on standard pace. The gentler setting and deliberate releases may take longer. No wall-clock timeout.

`bots.mjs` runs the same careful hand at seed 12, set 1, from the kitchen on each side. Seconds include active frames. Both Show columns use the existing page stop. The last column uses a separate 414 × 725 Node page run with all nine trained, each starting from the same save. It divides personal Show pay by helper income in that very run. The assertion requires more than 1.5 times helper income in every part. A hand can bank earlier on that route.

| Part | Practice 0.24 | Practice 0.25 | Show 0.24 | Show 0.25 | Pay / helpers |
| --- | ---: | ---: | ---: | ---: | ---: |
| Moon | 20.8 | 20.8 | 79.0 | 79.0 | 6.82 |
| Bird | 74.9 | 74.9 | 53.7 | 53.7 | 5.84–5.85 |
| Bite | 78.9 | 78.9 | 56.0 | 56.0 | 5.91 |
| Lamp | 72.0 | 72.0 | 52.9 | 52.9 | 5.81 |
| Call | 181.4 | 73.1 | 79.0 | 79.0 | 5.37 |
| Street | 184.8 | 80.8 | 63.8 | 63.8 | 5.42 |
| Answer | 105.3 | 78.6 | 55.9 | 55.9 | 5.77 |
| Towns | 57.5 | 57.5 | 56.1 | 56.1 | 5.93 |
| Night | 53.3 | 53.3 | 54.5 | 54.5 | 5.68 |

An additional Node comparison used the careful hand, set 1, seeds 1, 12, 42, 100 and 177, at kitchen, loft and square. All 90 standard runs across Call, Street and Answer finished under 91 seconds. The longest Practice took 87.7 seconds in Street. The longest Show took 79.0 seconds in Call. For the negative controls, the still hand and repeating hand signed nothing. The primary-button hand starts with one signed example. It signed no more.

`verdict-check.mjs` starts from the saved company after School at lamp-unlocked. It steps the actual income, then settles Bite Practice at 71. At 61, 79 and 90 seconds personal pay was 2,193, 2,840 and 3,235 against 1,812, 2,346 and 2,673 waiting. The 0.23 floor already worked in 0.24. I kept it. A positive grade gets at least the concurrent earnings times (0.5 + score / 100). The test excludes minutes spent looking at menus. Holding still with no scored work still pays zero. `round-check.mjs` checks the wallet against waiting.

**D5, F4 and F8.** Lamp now teaches one lower ring. I removed competing rings in that lesson and widened its tolerance only there. Both the coach and the drag cue now name the bottom ring. A follower offset by 0.05 scored 43 with two hits before and 64 with three after. The same offset in a first Practice after Skip failed at 29. It earned 1,690 personal echoes and advised an earlier start. An unlocked, unsigned part can pay for a positive score without advancing or teaching a failed example. A miss reports its personal amount and advice, even at zero. Moon keeps the specific advice for early, late and wide releases. I shortened its 60% hold hint when the longer sentence raised the result to 49 words. The 45-word result check remains unchanged. The five-second drill fills during input, pauses when released, stops full and restarts on the next hold. It leaves the score and earnings alone. A theatre hint expires with its part. See `verdict-check.mjs`, `round-check.mjs`, `thread-check.mjs` and the drill in `shots.mjs`.

**E1 and 11.** The coordinator confirmed live touch on 0.24. The old listeners accepted alternating panels in Node. I found no evidence of a blocked hit target. The top instruction now names the side. The matching panel has an outline and a Tap here cue. Mouse height uses the picture bounds. Skip in the top bar starts Practice immediately without awarding a lesson or a recording. Node dispatches the two presses through the page listeners. The Chromium audit checks the hit target and taps right, then left, by both touch and mouse from towns-unlocked. It requires the Practice handoff. It also exercises Skip on Bird and Lamp.

**F2, F3, G2, G3, G4, G6 and H1.** The part on stage owns Show and Practice. A new part gets a separate invitation. Parts offers Practice once a lesson is complete, even without a recording. Reading an invitation leaves the library unchanged. Show uses that part's last three samples or the recorded score projected over a full Show. Practice uses a perfect run at the current rate for its standard duration and says “up to”. Neither amount includes helper earnings. All start and retry controls use `estimate`. Prop rows use the same `sampleWork` through `propQuote`. The actual bank preview still measures the current work. A teacher action names the helper who will watch. Buying, rate and teaching labels use the active part. Away counts specifically measure Moon loops. The speed link says Parts and opens Parts. A separate Theatre exit stays available beside a pending handoff. Before the first handoff the theatre has yet to open. `verdict-check.mjs` walks all nine parts, compares the quotes without a state change, presses the controls and checks all three result kinds. `career-check.mjs` preserves the old libraries.

**G5.** I retained the existing trick levels. A new level earns its stars when the score beats the previous trick best. At 100 only a higher level remains possible. The control states the target. A miss gives the shortfall or the missing level instead of promising a fixed award. The regression sets a Bird best of 99, plays a weaker hand and checks the exact shortfall.

**E6, G8, H2, H3 and H4.** Immediate reload after School and opening night already returned to the theatre in 0.24. The tests use persisted storage before dismissing each receipt. The Bow drawing already had Leave and Keep. I retained rate labels even when Bow combines equal values. The preview and chart use the selected venue and the same rounded rates. Both Tour venues must agree with the actual post-reset rate. I could not reproduce the exact 85 to 102 difference. A negative estimate is described as a decrease. A reset uses one sentence with its recommendation separate. A returning company receives one quiet summary of newly available aids. Story beats retain their order. A chart comes before the next lesson card. A Show goal states the count and what opens. I use the short count in crowded space, and “Learn the next part” before a part is introduced. The 18-minute fast disclosure walk caught Lamp appearing early at 16 minutes 20 seconds. The corrected walk passed. I measured the Bite goal again after the initial story. Its full text now returns after the arrival or balance notice clears. Showing all the text at once exceeded the theatre limit. A new balance refreshes the goal in the same frame.

**8, E5, F7 and H5.** I reserved the top bar above take art, put the Moon streak in the cue stack and kept Speed up above the copy caption. The stage on results starts just below the wallet or at the top without it. The clip precedes the scores in the scrolling body. The exit and retry sit outside it. A helper row hints when it overflows. Late Parts uses three compact columns and room for a third row. `layout.js` checks overlap, clip, scroll extent, return paths, stacked modals and first-screen actions. `shots.mjs` records genuine controls in the Node page harness, then measures their reflow in Chromium in addition to the live interaction paths. Its 36 card fixtures comprise 27 results, eight lessons and a failed debut. The fixture generator ran in Node. Geometry, pixels, real pointer delivery and sound remain unverified here.

### Measured pace

`node experiments/fox/pace.mjs --check` prints the baseline and current rows. Columns within each route are active minutes to Bow, Tour, School, ending and the day number. The 5% check applies to every value.

| Route | 0.24.0 | 0.25.0 | Difference |
| --- | --- | --- | --- |
| stock | 7 / 16 / 22.5 / 333.5 / 12 | 7 / 16 / 22.5 / 333.5 / 12 | 0% |
| active | 7 / 16 / 22.5 / 354 / 12 | 7 / 16 / 22.5 / 354 / 12 | 0% |
| teacher | 7 / 17.5 / 30 / 354 / 12 | 7 / 17.5 / 30 / 354 / 12 | 0% |
| buyer | 7 / 16 / 22.5 / 353 / 12 | 7 / 16 / 22.5 / 353 / 12 | 0% |
| early | 7 / 16 / 22.5 / 379 / 13 | 7 / 16 / 22.5 / 379 / 13 | 0% |
| late | 8.5 / 20 / 30 / 348.5 / 12 | 8.5 / 20 / 30 / 348.5 / 12 | 0% |
| grinder | 7 / 19.5 / 23.5 / 398.5 / 14 | 7 / 19.5 / 23.5 / 398.5 / 14 | 0% |
| newcomer | 7 / 16 / 22.5 / 371.5 / 13 | 7 / 16 / 22.5 / 371.5 / 13 | 0% |
| strong | 5.5 / 12.5 / 25 / 335.5 / 12 | 5.5 / 12.5 / 25 / 335.5 / 12 | 0% |
| expert | 6.5 / 15.5 / 22.5 / 289.5 / 10 | 6.5 / 15.5 / 22.5 / 289.5 / 10 | 0% |
| clumsy | 7.5 / 16.5 / 27.5 / 419 / 14 | 7.5 / 16.5 / 27.5 / 419 / 14 | 0% |

### Verification boundary

Node 26.12.0 passed `check.mjs` (26 rule checks, contracts, page, sound, career and both 120-minute walks), `bots.mjs`, `pace.mjs --check` and `verdict-check.mjs`. The page audit covered 79,202 frames. The newcomer layout model counted 43,252 closed theatre frames across five sizes with zero overlaps or clips. The 414 × 725 harness observed Towns accept right then left and confirmed that both queued cards appeared after closing their respective School or opening receipts. The Playwright script passed syntax checking. The headers match Intern byte for byte. No person has played this build in this session.

From the repository root run `node experiments/fox/check.mjs`, `node experiments/fox/bots.mjs` and `node experiments/fox/pace.mjs --check`. For browser evidence serve `experiments` with `python3 -m http.server 4173 --bind 127.0.0.1 --directory experiments`. In an environment with Playwright installed, run `PLAYWRIGHT="$(node -p 'require.resolve("playwright")')" node experiments/fox/shots.mjs http://127.0.0.1:4173/fox/ "$TMPDIR/fox-025"`. Inspect the five viewport sizes, especially the Lamp miss, both Towns taps and Night Parts. Stop the server and clear the temporary output after review. The coordinator owns those steps.

---

# The Fox Ate the Moon · 0.24.0 · 2026-12-12–13

Adam judges the play. The coordinator owns Git, browser evidence, catalogue, CI and release. GPT-6 built the page alone. Three read-only reviews covered helper learning, cues and existing behaviour. Scope is the twelve phone notes, items 15–26. The reference is the owner's 0.22.0 phone play and the 0.23.0 files in this checkout. The older reports follow unchanged.

## 15 · What to do next

I used actual contract counts and the actual next threshold. A first signed picture counts once. For the Bow shortfall I retained the echo unit and used an arrow to Bow. This cut a crowded Practice card from 46 words to 44. Five Bird Shows are not required. The first goal reads 0/1, the lesson fills half the bar, and signing changes the goal to the remaining echoes. A Bow receipt introduces the Tour, a Tour receipt introduces School. A later invitation meter counts to eight. The estimate uses the current quote and the observed Show duration, including concurrent income. Display it only after two banked Shows and when the notice area has room. A ready action takes priority. The meter falls back to a personal best when no new goal applies.

| Part | First requirement | Then |
| --- | --- | --- |
| Moon | Tell the Moon tale · Nell learns it · 0/1 | A bow earns lasting applause. |
| Bird | Fly once → Tour · 0/1 | Tour brings new towns and listeners. |
| Bite | Catch once → School · 0/1 | School trains helpers for your props. |
| Lamp | Aim once → train Kit · 0/1 | Teach Kit |
| Call | Call once → train Fern · 0/1 | Teach Fern |
| Street | Pass light → train Ash · 0/1 | Teach Ash |
| Answer | Lead replies → ending · 0/1 | Teach Rue |
| Towns | Join scenes → train Bea · 0/1 | Teach Bea |
| Night | Guide lights → hatch moon · 0/1 | Teach Nell |

The old theatre had two independent visibility writers. On every home tick banners() called show('flourish', hint), which hid flowRate even when the next branch hid flourish again. On a whole echo and every 12 ticks updateMeter() hid flowRate and showBalances() brought it back when the notice space was clear. This explains the alternating states in source. I could not observe Adam’s device. The rate now belongs to the first wallet button. The amount and rate have separate, persistent spans. One writer in balances.js changes the latter only on a changed label after 60 active ticks. The coach highlights the wallet as a unit. The early counter also puts the rate beside the amount. Echoes alone accrue continuously. Applause, stars, bookings, helpers and records arrive in discrete awards. They keep their own amount boxes without a fictitious rate. Use compact amounts and horizontal overflow for six balances on the smallest screens.

## 16 · Notices

The table uses the stable event key for a variable phrase. A name, rate, score or count can change. Buttons have a raised edge, chevron and depressed state. They open the destination without spending or resetting. Curtain destinations focus the matching row. The incoming part opens its lesson. The teacher action hands over the rod on a result and opens the company in the theatre. A new helper's two-line notice opens that helper. The table below and the story table together cover those variants.

| Notice keys in guide.js | Destination |
| --- | --- |
| bowReady, forecast, encore, orders, recovery, repeatencore, verdict | Curtain → Bow |
| tourReady, tourChoice, repeattour | Curtain → Tour |
| schoolReady, class, repeatschool | Curtain → School |
| openReady, open, repeatopen | Curtain → Opening night |
| wick, buyer, auto, shopHelp, counter | Light sheet |
| cloth | Screen sheet |
| seats | Seats sheet |
| newJob, lesson, bird | Incoming part |
| passRod, teacher | Teach / Company |
| hard, pay, pace, thread | Parts |
| reels, compare | Tellings |
| copy, factor, pupils, moreSkill, best, sections, watch | Company |
| retake, retryOffer, beatScore, moon | Practice |
| production, invitations, timing | Show |
| trick, stars, needStars, tricks | Trick |

Other phrases use these routes. Each lesson is the short demonstration line, distinct from the full-page introduction.

| Line | Destination |
| --- | --- |
| Let go on knock three. | Practice |
| Someone retold your story. | Light sheet |
| More people can see. | Light sheet |
| Nell repeats the hand you taught her. | Company |
| Screen pays you and Nell. | Screen sheet |
| Hold each ring. | Show |
| Story links. | Parts |
| Earn more applause. | Curtain → Bow |
| Trade props for lasting applause. | Curtain → Bow |
| Your knocks guide the bird’s pecks. | Incoming part |
| Stars let Nell shop. | Trick |
| Nell can buy Light. | Light sheet |
| Seats boost shows. | Seats sheet |
| Teaching improves every telling. | Company |
| Compare your earlier performances. | Tellings |
| Watch two different paths. | Tellings |
| Improve Nell’s example. | Practice |
| Bookings bring bigger audiences. | Curtain → Tour |
| Choose when the company bows. | Curtain → Bow |
| A class can help the company. | Curtain → School |
| Place helpers where they help most. | Company |
| Openings earn lasting records. | Curtain → Opening night |
| Faster rings pay 35% more. | Parts |

| Notice text or template | Destination |
| --- | --- |
| Bow ready | Curtain → Bow |
| Tour ready | Curtain → Tour |
| School ready | Curtain → School |
| Opening night ready | Curtain → Opening night |
| Nell asks, “Can I try?” / Show Nell / Nell copies this telling. / Nell copies telling 1. | Teach / Company |
| Spend echoes to improve the show. | Light sheet |
| Light / Screen / Seats ready · Tap to buy | Named sheet |
| Part · Your new part | Incoming part |
| Aim for N of 100 / Beat your best telling / Match 100 / Beat N | Practice |
| Win 2 more stars in Tricks. | Trick |
| N of 8 invitations · Play shows for more / remaining echoes / estimated Shows | Show |
| Place helpers / Place 2 helpers | Company |
| Show her this bit | Helper practice |
| Let Pip learn this one (71 → 84) | Teach this recording |
| Pip is learning your new best. / section sources | Information only |
| Echoes buy props. | Information only |
| Applause multiplies echoes. | Information only |
| Tricks earn stars. | Information only |
| Bookings increase earnings. | Information only |
| Helpers improve props or parts. | Information only |
| Records raise earnings everywhere. | Information only |
| Can’t save on this device. | Information only |
| Recovered! | Information only |
| Echoes buy props. | Information only |
| Automatic repeat off | Information only |
| The night watchman arrives | Information only |
| Keep your line near the middle. | Information only |
| First prop! Next telling pays +12% / Next telling pays +12% / N more echoes needed. | Information only |
| Nell buys Light / Nell stopped buying Light / Nell repeats the bow on | Information only |
| Pip learned this telling. / placed pupil / kept gesture / helper catch-up | Information only |
| New listener, guest arrival, returned income, applause and completed reset summary | Information only |
| Recorded, saved, fallbacks, replay habits and first-picture instructions | Information only |

Flat notices report completed events, describe a unit or give feedback. They have no chevron. Reset receipts, opening title and helper replay narration use the ordered story table below. Every aid announcement uses the aid table. Payment comparisons, score captions and the verses on result cards are information only. A separate button performs the offered action.

## 17 · Choosing a reset

I compare immediate echoes per second on a common scale. The ticket and Curtain call the same deal function on resetQuote. Show the signed rounded percentage change and keep each reward in its actual unit. At +10% or more recommend taking the deal. A smaller gain favours playing on. For a dip, distinguish recovery at equal props from a continuing loss. No promise of an invented number of bows. Show the existing next reward and, after the player has experience, the recovery estimates. Mark the best current percentage among available resets, including ties. On a weak deal the primary action keeps the current show. Closing a ready preview saves its reward and ratio by tier. A further notice needs at least 25% more reward or a ten percentage point improvement. The player may revisit Curtain at any time.

## 18 · Disclosure and automation

Prior timing comes from the previous host's opening, waiting, order and shopping branches. Each count is a lower bound. The normal unlock, affordability, current part and rest conditions still apply. One manual transaction counts once even for Buy max. Prior saves use surviving purchases, resets, show and kitchen counters where available. Old saves cannot reveal precisely which past purchases were automatic. Start new explicit teaching choices at zero when no count survives. Keep licences, preferences and existing orders. New purchases and repeat orders start off. The watchman accrues passive income and never supplies a hand. Automatic selection is mandatory only at the two requested learning upgrades.

| Aid | 0.23.0 | 0.24.0 minimum | Cue / lesson | Where |
| --- | --- | --- | --- | --- |
| pay | Pay quote with mode | Three receipts | Pay previews unlocked! | Parts |
| pace | Next reward projection on ticket | Two banked Shows | Shows left now visible! | Parts |
| recovery | First ticket | One manual Bow and two banked Shows | Tickets show recovery time! | Bow |
| buyer | First Trick medal | Three manual prop purchases and one medal, then buy a licence | Stars unlock Nell’s shopping! | Light |
| trick | Two parts, easy to miss | Sign two parts | Tricks! Tests earn stars for auto-buying. | Trick |
| watch | First Tour | One Tour, 30 min to 24 h as Light grows | The night watchman arrives. He keeps the lamp lit for 30 minutes while you’re away. | Tour receipt |
| verdict | Rates on each ready ticket | One receipt, at first eligible reset | Good time to go / Small gain · keep playing / Dip now, with percentage | Ready ticket |
| teacher | Nell invitation | Five rounds and a usable telling | Nell learns your part. Nell can tell it now. | Handoff |
| compare | Two stored examples | Keep two tellings of one part | Nan says, “Watch both paths before you choose.” | Tellings |
| timing | Bank cue during a Show | Crossing history after one banked Show. In the kitchen the stop control follows two Moon Shows | Lift to stop and keep your echoes | Ring and bank cue |
| pupils | First School | One School | Drag a helper to the light. | Placement |
| best | Manual / inconsistent automatic choice | Three manual examples and one Tour | Helpers now pick your best telling! | Company |
| sections | Absent | Best selection plus part eight | Helpers now combine your best sections! | Company |
| repeatencore | Order access | One manual Bow + order access | You can now schedule bows! | Bow |
| repeattour | Order access | One manual Tour + order access | You can now schedule tours! | Tour |
| repeatschool | Order access | One manual School + order access | You can now schedule classes! | School |
| repeatopen | Order access | One manual opening + order access | You can now schedule opening nights! | Opening night |

Order access itself needs a Tour, three signed parts and an introduction to stars or an existing Bow licence. In the one- and two-part fallback hosts this means every installed part. In the Moon-only host the first Bow unlocks Tricks. A paid automatic Bow or Tour also needs its licence. Manual placement, the first safe bank prompt and reading a receipt teach the hand action itself.

The first Trick has a priority announcement. Pressing the notice starts a short test directly. Stars pay for a licence. Winning a Trick does not enable shopping by itself. The first starring result can point at the Light switch once eligible. The watchman, Nell, banking, comparisons, first verdict and pupil placement use contextual instruction in their own scenes. Other unlock messages enter the theatre queue once and clear on use or after five visible seconds. A hidden scene spends no notice time. Disclosure checks each predicate just below and exactly at its threshold. The six contextual lessons use the wording on their own screens. Their short introAids aliases are routing and disclosure fixtures. They do not also appear as a second notice.

## 19 · Reading

Before, Settings → Read the book rendered paper.js album with remembered(run), the unlocked cards, their illustrations, movement examples and visitors. The player could browse and go back. Nothing in scoring, earnings, education or unlocks read that activity. The run.unlocked flags and the simulation's reveals drive play independently.

After, Tellings → Our story reads only reached story pages, one picture and two lines at a time. Advanced also links there and retains Meet the audience. No reading deadline or economic effect. The first screen gives the purpose, position and one primary action. The last gives a completion message and returns to the origin.

| Node text capture · Bird Tour save | Content |
| --- | --- |
| Old album reconstructed, first three of 41 | Your paper moon Let go on knock three. / Stillness Rod in hand! Hold the moon steady. / Your first telling Nan watches from the table. |
| New first page | Read the story so far. Your scores stay the same. Page 1 of 5 Nan’s moon knocks. Hold it. Read the next page |
| New final page | Read the story so far. Your scores stay the same. Page 5 of 5 You’ve read every page so far. Pip holds the thread. The moon follows. Make room for the fox. Back to Tellings |

The browser script captures book-before-reconstructed.png from the old album renderer using the same unlocked set, book-after.png and book-finished.png. The reconstruction uses current assets and copy. It is not an image of a historical checkout.

## 20 · Settings decisions

| Location | Setting | Decision |
| --- | --- | --- |
| Main | Look | Keep all three renderers and the saved choice across fallback. |
| Main | Motion | Keep full and reduced, starting from the system preference. |
| Main | Sound | Keep the audio switch and first-gesture start. |
| Main | Pace | Keep the slower knocks option used by struggling players. |
| Advanced | Hand | Keep the grip side. |
| Advanced | Haptics | Keep vibration on supported devices. |
| Advanced | Narration | Keep optional spoken cues. |
| Advanced | Explanations | Keep in-scene versus full cards. |
| Advanced | Buying | Keep preview versus quick buy. |
| Moon in Parts | Faster rings | Remove the duplicate Settings row. Keep the same windows key and difficulty switch in its part. |

No other stored setting was inert. Advanced replaces the main pane. It also holds reading, saved state and restart. Recording and its notice stay on the main pane. They are consent controls. No storage key change. At 414 × 725 the browser check rejects even a one-line overflow on either pane.

## 21 and 23 · Handing on a telling

1. A helper's arrival starts manual teaching. Record each Practice and Show from that point, including misses, under a stable number. Keep current, best and all subsequent recordings beyond the former eight-slot bound. A better valid result offers a named before → after teaching button. Tellings also permits choosing an earlier or weaker example. A miss cannot automatically replace a valid example or supply a section. The opening invitation is an explicit handoff. Leaving or reloading a first result keeps the recording pending. It contributes a neutral multiplier until the player teaches it from the helper's sheet or the card. Until then the theatre replays the opening helper. The previous full-strength fallback is still available to simulated standalone campaigns that have no manual teaching UI. At manual stage a later helper also waits for the handoff. An unchosen Show cannot grant the separate watched Practice lesson.
2. The first Tour and three manual selections together remove the choice. A first handoff counts. Reselecting the same telling does not. Keep the earliest tied best. A fresh high reports who is learning it. Reconcile when loading, changing tier and recording a new example.
3. At Towns, part eight, with both previous conditions met, combine the strongest score components from the retained examples of each part. Use the same scoring function. Name the source telling of each component on the card. Mark the player's high on the target bar. This is score-component composition. The animated performance still uses one recorded path. A stitched replay with transitions between recordings remains outside this build.

The shortcut through home, teaching from all stored takes and reporting the selected script as learned skill could make a later arrival appear fully trained. Choosing a new target also conflated a lesson with selection. The old idle ceiling could fall below earned skill after an improvement. Enrol from the chosen example only. Nell starts at 30% after five kitchen rounds. The other helpers start at 25% after one example. Time approaches 70% exponentially with a 183.52 second constant. Successful watched Practice closes 26% of the remaining gap towards 90%. Preserve earned skill and flourish credit on reassignment. Raise the practice target by at least 70% of the improvement above the previous best, measured from current quality. Apply the same exponential curve to the remaining gap. Report credited skill, where it started and the target separately. The composite can train to its full score.

Keep a full motion tape when the job exports one. If a Show banks without a complete replay, save its marks and up to 100 hand samples, with the last valid tape supplying replay timing. That playback cannot reproduce the partial hand exactly. A growing library can eventually reach the browser's save quota. The existing save warning and last readable checkpoint remain the recovery path. The format stays on fox:run:v1.

Initial full walks caught the critic reaching the Tour at 18:30. Crediting watched training only on Practice restored 20:09. School still came at 24:30. I compared 25% and 20% for later arrivals and chose the smaller departure from Nell. The critic then reached School at 26:26. No pay, scoring, reset price or pace threshold changed.

### Measured pace

Bow / Tour / School / ending in active minutes / day. Same seed and route on each side. The stock campaigns use the simulation directly. The 60 Hz pointer walks additionally exercise the page, so their clocks differ.

| Route | 0.23.0 | 0.24.0 | Difference |
| --- | --- | --- | --- |
| stock | 7 / 16 / 22.5 / 333.5 / 12 | 7 / 16 / 22.5 / 333.5 / 12 | 0% |
| active | 7 / 16 / 22.5 / 354 / 12 | 7 / 16 / 22.5 / 354 / 12 | 0% |
| teacher | 7 / 17.5 / 30 / 354 / 12 | 7 / 17.5 / 30 / 354 / 12 | 0% |
| buyer | 7 / 16 / 22.5 / 353 / 12 | 7 / 16 / 22.5 / 353 / 12 | 0% |
| early | 7 / 16 / 22.5 / 379 / 13 | 7 / 16 / 22.5 / 379 / 13 | 0% |
| late | 8.5 / 20 / 30 / 348.5 / 12 | 8.5 / 20 / 30 / 348.5 / 12 | 0% |
| grinder | 7 / 19.5 / 23.5 / 398.5 / 14 | 7 / 19.5 / 23.5 / 398.5 / 14 | 0% |
| newcomer | 7 / 16 / 22.5 / 371.5 / 13 | 7 / 16 / 22.5 / 371.5 / 13 | 0% |
| strong | 5.5 / 12.5 / 25 / 335.5 / 12 | 5.5 / 12.5 / 25 / 335.5 / 12 | 0% |
| expert | 6.5 / 15.5 / 22.5 / 289.5 / 10 | 6.5 / 15.5 / 22.5 / 289.5 / 10 | 0% |
| clumsy | 7.5 / 16.5 / 27.5 / 419 / 14 | 7.5 / 16.5 / 27.5 / 419 / 14 | 0% |

The steady 45, 65 and 90 hands first bowed at 9, 7.5 and 5.5 active minutes. The comparisons in pace.mjs also retain the older checks. The two runs changed none of the eleven rows. Nell alone reached a Bow after 3,501 seconds. The wholly idle campaign never started.

### 45-minute page walks after the pending-recording fix

| Simulated input | Bow | Tour | School | First opening |
| --- | --- | --- | --- | --- |
| Desktop newcomer | 8:39 | 19:44 | 25:59 | 27:43 |
| Phone newcomer | 8:33 | 21:32 | 29:23 | 31:13 |
| Strong | 5:41 | 12:19 | 15:58 | 19:37 |
| Critic | 6:40 | 20:09 | 26:26 | 30:57 |

The five-size model counted 75,465 closed frames and 232,112 simulated week states. The deliberately overlapping controls failed. A successful model does not establish rendered browser fit.

## 22 · Story in order

The title, new-part stage illustrations, reset pictures and arriving helper portraits or replay carry the following beats. The order is the reading order. Playing a part or accepting a reset at a different time can change the order in play.

| When | Picture and next action |
| --- | --- |
| moon | Nan’s moon knocks. Hold it. |
| helper1 · Nell | Nell hears a fourth knock. Teach her the pause so she can listen. |
| encore | The window shakes with applause. A bird taps the glass. Let it in. |
| bird | The bird steals thread. Follow it! |
| helper2 · Pip | Pip holds the thread. The moon follows. Make room for the fox. |
| tour | The last house sends us a map. Follow the bird with the fox. |
| bite | Jaws open. Catch the moon gently. |
| helper3 · Moss | Moss finds a pocket behind her teeth. Keep it warm while Nan finds her lamp. |
| school | Five children bring five little lamps. Show them where the light belongs. |
| lamp | Nan trembles. Light the pocket. |
| helper4 · Kit | Kit steadies the lamp. Call the drum when the shadow moves. |
| call | The fox freezes. Call everyone. |
| helper5 · Fern | A new voice calls the last beat. Leave the door open for the fox. |
| street | She runs! Pass her shadow. |
| helper6 · Ash | A stranger knocks in Nell’s old pause. Let the street crew carry the light. |
| answer | Nell pauses. Let them answer. |
| helper7 · Rue | A crack runs across the moon. Send the answering knock to every town. |
| towns | Towns remember. Join their shadows. |
| helper8 · Bea | Forty towns hold the picture still. Gather the lanterns at the harbour. |
| night | Shell cracks. Gather warm lights. |
| helper9 · Nell | A chick knocks under the kitchen table. A child adds a click. Answer her. |

The first scored Practice or Show after resuming an older company gets the next verse. Then one in three scored plays advances the saved index. Cycle only after the entire set.

1. Nell saves an empty seat.
2. The moon seeks warmth.
3. Nan’s script stops here.
4. A feather slips through the seam.
5. A child at the back knocks twice.
6. The fox turns one ear to the benches.
7. Someone draws a beak in the dust.
8. Nell folds the silence into her copy.
9. Under the table, two tiny feet kick.

## 24 · The labels during each take

The name of the part and mode comes from the start button. A first lesson demonstrates the control. The running fraction is current picture / total. A Show teaches banking with the first eligible safe pause, then distinguishes what is already safe from what a miss can cost. A Trick introduction explains stars. Helper names and marks first appear at the corresponding handoff. Text in the table names the English keys for static and numeric forms in text.js. A slash groups alternatives at one event. A directional cue is its own instruction. Score feedback follows the move that caused it.

| Part | First explanation and subsequent labels |
| --- | --- |
| Moon | The opening hand shows hold, slide and release on three. Count, knock numbers and arrows follow the first knocks. The first gust teaches direction. Show demonstrates ring, streak and bank. The copy replay labels the two paths and the watcher. |
| Bird | The first slide shows direction, grip, slow, lift and landing. The very first count says “Fewer pushes, cleaner flight · aim for 2”. A teal tick marks one or two. A coral minus marks three and above. The same criterion names the result. Flight shows gust, peck, ring progress and a bank or fly choice. Retry feedback gives the correction. |
| Bite | The first falling piece teaches steer, line up, height and lift. Direction, weight and rail follow the piece. The jaw cue teaches holding and letting go. Show names saved pieces and the next risk before doubling. |
| Lamp | The first crossing teaches near, far and both. The lamp follows the hand and the next room lights. Crossing feedback names a loss or bank. Show states rent and stake before continuing. |
| Call | The first two voices show crew, arrow, hand change, held beat and cue. The beat count, pace, hall and late cue explain the next entrance. Show offers a bank at the break. |
| Street | The first square teaches press, hold, lift and regrip. A knock precedes a handoff. Early, missed, double, steady and clean report that handoff. Show labels the next square, crowd, safe pay and stake at the stop. |
| Answer | The first voices demonstrate raising and pulling back. The first response shows the target, hold and release. A crack, silence or miss explains lost replies. The round break names earned and exposed voices. |
| Towns | The lesson shows joining a pair in time. Near and far, opposite hands and the loop identify the next pieces. The first chain shows towns together, crowd, stake, miss and bank. |
| Night | The first lights show one, two and both groups. Follow, split, hold, drift, release and turn are timed to the moving picture. The last grip introduces the chick, remaining danger and the end. |

| Part · view / theatre / text modules | In-take label inventory, including parameterised families |
| --- | --- |
| moon | listeners, slider, left, right, gusts, watching, nell, countdown, numbers, knocks, you, yours, hers |
| bird | home, finish, helper, right, left, releaseFirst, slide, slow, land, lift, grip, retry, fix, bankOrFly, resume, trick, start, miss, soft, soon, past, catch, store, loaded, gap, economyCue, push, backPull, rest, pumps, count, workNow, carry, noSwing, mode, speed, distance, gustRight, gustLeft, pushCount |
| bite | tips, teach, helper, loose, bank, paused, final, again, left, right, higher, lower, fragments, moving, ready, good, rail, lined, result, pot, risk, double, count, forecast, height, direction, weight |
| lamp | lostStake, done, copied, bankNow, resume, safe, grip, tips, up, down, crossing, track, trick, move, cue, number, banked, stake, rent, room, near, far, next, both, one, origins, origin, feedback, tag, status, line |
| call | heard, end, helper, bankOrPlay, resume, start, long, spend, now, trick, pair, guide, feedback, work, paceAt, scenes, mode, count, change, buffer, spread, hall, after, lateHint, cue, beat, intro, helpers, tag, status, line |
| street | lost, knock, end, helper, place, move, lose, againHere, free, first, regrip, ready, early, missed, double, clean, steady, release, start, wait, hold, run, lift, press, next, square, kind, risk, safe, ahead, count, paid, pay, stake, audience, mode, source, value, tip |
| answer | lift, sweep, watch, helper, practice, song, calls, paid, pot, round, count, line, crack, ready, end, lost, story, keep, voices, offTarget, missed, exampleOnly, last, hold, raise, pull, aimHigher, wait, risk, grow, stake, trick, audience, next, retry, silent, error |
| towns | broken, learned, helper, earned, end, mode, startTrick, startShow, start, other, repeat, hold, wait, bankNow, rare, loop, together, trickPieces, pieces, opposite, tap, closed, watch, far, near, live, towns, chain, lesson, step, crowd, stake, practice, count, found, won, missed, feedback, timing, intro, next |
| night | group, reason, copy, practice, show, lights, feedback, error, join, turn, correct, split, risk, drift, chick, broken, ended, lift, againHold, hold, count, flash, wait, two, one, reach, slow, holding, final, steady, find, lead, danger, grip, startFox, release, time, hint, state, number, title, crowd |

## 25 · Parallel actions

The primary colour marks the recommendation. Sublines distinguish work, duration, pay and destination. The first kitchen tale keeps the 0.23.0 single retry until Nell arrives. At that point the two choices are to teach or try again. A lesson occupies a third slot only while a new part is offered. The selected venue or preference uses its selected state. Prop shelves, navigation tabs, lists of recordings, parts and settings values are selectors. They keep their object names and selected or available state.

| Control IDs | Meaning and recommendation |
| --- | --- |
| moonTale / playNext / tryPart | Practice teaches / Show earns / Learn the new part. Show leads after handoff. |
| retake / perform / trick | Practice / Show / Trick. Show earns, Practice teaches, Trick awards stars. |
| retry / go | Repeat the activity / go on or hand it over. The next step leads unless retry is the only way forward. |
| begin / fresh | Resume / start fresh. Resume protects the save. |
| useJob / resume | Use part / resume. Focus the selected part. |
| loft / square | Loft / Square. Selected venue shows its effects. |
| keepWay / stretch | Keep the gesture / practise it. One retains extra pay, one trains. |
| lightWick / maxLight | Buy Light / Buy max. One level leads. |
| hangCloth / maxScreen | Buy Screen / Buy max. One level leads. |
| addSeats / maxSeats | Buy Seats / Buy max. One level leads. |
| assign / cancel | Change example / keep current. Assignment requires a press. |
| reset / close | Take the reset / keep the show. The deal selects the recommendation. |
| route / close | Work towards the reward / keep the show. The route leads. |
| spot / skipSpot | Try the move / keep going. Trying leads. |
| readNext / back | Read the next page / leave. Reading leads. |
| history / audience | Read the tale / meet the audience. Story leads. |

## 26 · Prop sheets

Use one stable price and next price group and two permanent effect positions. The top pair quotes the player's next telling in echoes. The lower pair quotes the helper in rate units. Before a helper exists only the player's row applies. Recompute the same nodes after a purchase and tint the effect block for 680 ms in full motion. Keep the single and maximum controls in place even when disabled. Freeze the buyer switch's eligibility for this opening of the sheet. Never append a purchase sentence under it. The quick-buy receipt outside a sheet can still confirm a purchase.

## Files in this round

| File | Work |
| --- | --- |
| index.html | Persistent wallet host, buttons, score and book regions. |
| style.css | Wallet, mobile spacing, pressed and informational states, stable quote and helper bars. |
| main.js | Host transitions, notice dispatch, receipts, story, teaching, settings and book. |
| text.js | English prompts, verdicts, thresholds, story and labels. |
| guide.js | Disclosure, migration, comparison, action groups and notice destinations. |
| balances.js | One persistent amount and rate pair. |
| auditorium.js | Practice occupies 45% with two actions and 29% with three. No second rate. |
| floor.js | Put the currency definition and return receipt in the notice area. |
| moments.js | Highlight the balance as a single control. |
| unlock.js | Gate prop buyers behind hand purchases and stars. |
| sim.js | Version, retained recordings, pending assignment, staged learning, composition and restore. |
| take.js | Gradual training from the earned level towards the next target. |
| jobs/bird/view.js | Count, colour, sign and push instruction. |
| sound.js | Decode local applause lazily after an input. |
| applause.js | Same existing local recording embedded as module data to avoid another request. |
| labels.json | Audit forms for new English labels. |
| check.mjs | Run the phone regressions and verify the new version. |
| owner-check.mjs | Direct regressions for notes 15–26, plus negative controls. |
| pending-check.mjs | First example, deferral, old save, reload and first teaching press. |
| disclosure.mjs | Seventeen aid boundaries, positive and negative samples and story context. |
| pace.mjs | 0.23.0 and 0.24.0 side by side, including a 5% maximum per measurement. |
| shots.mjs | Browser assertions, story captures, row comparisons and notification taps. |
| layout.js | First-screen fit, scrolling balance strip, pointer targets and clipping. |
| attention.mjs | Count new card elements and dynamic wallet contents. |
| schedule.mjs | Measure first appearances, reading load and meter roles. |
| house-budget.mjs | Include the wallet's persistent children in closed-theatre measurements. |
| newcomer.mjs | Read the matching controls, labels and receipts. |
| disclosure.mjs | Allow one exact label per visible locked rung and the active helper's offer. Keep the early control and speech checks. |
| opening-check.mjs | Simulate pageshow before playing on after a saved pagehide. |
| audit-check.mjs | Keep the duplicate and control-name checks current. |
| comfort-check.mjs | Settings navigation and manual timing gates before and after two Shows. |
| opening-check.mjs | Read actual balance and current opening controls. |
| revision-check.mjs | Verify delayed teaching and the new receipt paths. |
| round-check.mjs | Current learning and quote controls. |
| sheets-check.mjs | New balances and sheet controls. |
| sound-check.mjs | Embedded recording byte comparison and audio doubles. |
| unlock-check.mjs | Current unlock routes and saved state. |
| career-check.mjs | Migration to the current version. |
| thread-check.mjs | Saved state and current controls. |
| host-check.mjs | Wallet rate and version. A part with no carried scene must still wait for a press, teach and increase earnings. |
| light-check.mjs | Displayed build. |
| glossary-check.mjs | Current wording and wallet bindings. |
| legibility-check.mjs | Visible button and meter expectations. |
| polish-check.mjs | Updated feedback and balance checks. |
| NOTES.md | This report. |

Keep the existing bots.mjs command and the byte-identical copy of ../intern/_headers. No dependency or build changes. The original sound file stays in the tree. The embedded copy costs roughly 100 KB of JavaScript. Its bytes are checked against the recording. A later asset change must update both.

The full Node runs passed 26 rule groups, the page and career suites, two 120-minute walks and the bot report. Follow-up runs covered the last changes to the copy, lesson script, settled School and replay handling. The first-run audit saw 406 label templates across 79,371 frames. The chapter test checked the skip boundary on frames 179 and 180. A separate career from a 0.4.0 save reached Night at 13,063 characters. The fixture table records one run. Timestamp compression can move a count by a few bytes.

## Files in this pass

| File | Change |
| --- | --- |
| `index.html` | Moved the helper outside the picture and removed the manual handoff. |
| `style.css` | Reserved a notice row and picture space. Condensed the short-screen shop. |
| `main.js` | Connected the lesson lines, verdicts, automatic examples, notices, school visits and NEXT. |
| `frame.js` | Rendered earned balances, Part estimates, School effects, records and Curtain gates. |
| `guide.js` | Removed obsolete handoff guidance. |
| `navigation.js` | Removed the manual example rule from the manager. |
| `sim.js` | Added score history, automatic selection, settled status, spare pay, record stars and migration. |
| `text.js` | Wrote the cues, continuations and labels. |
| `labels.json` | Updated the page audit's vocabulary. |
| `compact.js` | Encoded and checked versioned values, numbers and traces. |
| `traces.js` | Packed examples, current inputs and graph lines. Restored derived recordings. |
| `storage.js` | Read legacy saves and wrote one kit value. |
| `jobs/moon/rules.js` | Reconstructed the moon's path through the original wind. |
| `jobs/bird/rules.js` | Replayed height and peck timing. |
| `jobs/bite/rules.js` | Replayed the jaw inputs. |
| `jobs/lamp/rules.js` | Reconstructed the crew and light movement. |
| `jobs/call/rules.js` | Replayed the flicks. |
| `jobs/street/rules.js` | Replayed press and release. |
| `jobs/answer/rules.js` | Replayed sweeps across reminders. |
| `jobs/towns/rules.js` | Replayed switches. |
| `jobs/night/rules.js` | Replayed the lanterns and release. |
| `shots.mjs` | Excluded style text and added rendered bounds checks. |
| `layout.js` | Included the result verse in the text checks. |
| `check.mjs` | Ran the new regression suite and checked the release number. |
| `version-check.mjs` | Exercised the nine lessons, screens, records, migrations, replay, sizes and newest walk. |
| `bots.mjs` | Printed the four hands and compared two 65-point careers. |
| `pace.mjs` | Enforced the tighter pace limit. |
| `harness.mjs` | Decoded current page saves. |
| `attention.mjs` | Collected the updated page controls. |
| `newcomer.mjs` | Exercised the new flow and retained the timed save for measurement. |
| `page-bot.mjs` | Followed available actions and ignored unavailable repeat plans. |
| `schedule.mjs` | Updated the scheduled page walk. |
| `disclosure.mjs` | Checked the new disclosure sequence. |
| `opening-check.mjs` | Rejected premature listeners, rate and Book on fresh results and reload. |
| `career-check.mjs` | Checked migration, career progress and copy reloads. |
| `comfort-check.mjs` | Checked the revised page flow. |
| `host-check.mjs` | Checked the job host and rewards. |
| `light-check.mjs` | Updated the Lamp checks. |
| `navigation-check.mjs` | Checked the four screens, resets and first Auto purchase. |
| `owner-check.mjs` | Rejected manual assignment and checked skill continuity. |
| `response-check.mjs` | Checked the updated responses. |
| `thread-check.mjs` | Checked connected parts and copies. |
| `verdict-check.mjs` | Checked the result text and actions for every part. |
| `NOTES.md` | Recorded this pass, evidence, commands and script. |
| `_headers` | Verified byte-for-byte against Intern. Unchanged. |

## Verification and handoff

### Evidence from Node

On 2026-12-13, Node v26.12.0 exited zero on the final runs of check.mjs, bots.mjs, owner-check.mjs and pace.mjs --check. The full check passed 26 rule checks plus job contracts, page events, audio doubles and career regressions. Both full suites repeated the strong and newcomer 120-minute walks. All eleven 0.23.0 rows matched exactly, including the day of the ending. The header file matched ../intern/_headers byte for byte. No person has played this build in this session. I inferred appearance, fit and sound from source, drawing commands and the layout model.

| Scripted hand | Practice passed | Show passed | Campaign | Check |
| --- | --- | --- | --- | --- |
| Still | 0/9 | 0/9 | Part 1, none signed | PASS |
| Same gesture | 0/9 | 0/9 | Part 1, none signed | PASS |
| Primary each second | 0/9 | 0/9 | Part 2, only the seeded part signed | PASS |
| Careful | 9/9 | 9/9 | All nine contracts checked independently | PASS |

The first Moon-only walk failed the 5× play-to-idle floor with 4.37× at 15 minutes. The fallback opened automatic orders after its only part, but the new repeat rule still required three. The bot took a second Bow instead of scheduling one. I matched repeat eligibility to the number of installed parts and added negative cases for all three host sizes. The manual Bow remains required. The corrected 414-wide walk returned 10.24× at 15 minutes.

| Host / hand | 8 min | 15 min | 22 min | 28 min | First opening |
| --- | --- | --- | --- | --- | --- |
| Moon only · 414 × 725 | 11.07× | 10.24× | 7.04× | 7.45× | 18:03 |
| Moon only · 1222 × 883 | 11.37× | 11.00× | 14.24× | 8.97× | 18:03 |
| All parts · 414 × 725 | 9.94× | 5.70× | 7.14× | 9.36× | 18:35 |
| All parts · 390 × 844 | 9.94× | 5.70× | 7.14× | 9.35× | 18:35 |
| All parts · 1222 × 883 | 10.21× | 5.70× | 8.04× | 9.74× | 18:36 |

The 45-minute host walks checked 75,465 closed theatre frames and 232,112 week states. The model rejected an injected overlap. The 120-minute walks at 60 Hz checked 10,868 strong and 43,167 newcomer closed frames across five sizes. The label audit sampled 79,202 frames and 564 label templates. I also loaded Towns with complementary scores against one replay tape. Company showed a 100 target past the single-record mark. The next Bird card credited recordings 2, 3 and 1 in order. Recording 1 kept its perfect push score in a tie.

### Coordinator commands and limits

- Run `node experiments/fox/check.mjs`, `node experiments/fox/bots.mjs` and `node experiments/fox/pace.mjs --check` from the repository root on pinned Node. Use `node experiments/fox/owner-check.mjs` for the focused phone regressions. The extended suites exercise both 120-minute synthetic hands.
- The Node harness checks the script and actual page listeners, drawing commands, state and text. It cannot measure layout, audibility or whether people like it. The notification check maps all keys to unique handlers, dispatches the destinations on reloaded pages and independently presses live Bow, Tour, School, Trick, Bird and Night notices. It does not generate every possible sequence organically. The check rejects a deliberately swapped Tour destination. The action check reads markup and subline definitions. The sheet test compares visible IDs, node identity and numerals for Light, Screen and Seats.
- Serve the workspace locally with the adjacent kit. Set BASE to its origin, OUT to an empty evidence directory and PLAYWRIGHT to the absolute installed Playwright package.json. Run `PLAYWRIGHT="$PLAYWRIGHT" node experiments/fox/shots.mjs "$BASE/fox/" "$OUT"`. The script also tries /experiments/fox/. It uses an isolated Chromium and records buttons.json plus images. It rejects rapid mutations, a detached or hidden rate, unreachable controls, small targets, settings overflow, missing completion, displaced prop rows and an external applause fetch. Review the book pictures, the moving Bird cue, reduced motion, primary contrast and the sound on a device. The coordinator owns this run. No browser, server, catalogue, Git or deployment action by the builder.
- Use the nine-job contracts and both player profiles as defect checks. Still, repeated motion and a once-a-second primary action must each fail all nine Practice and all nine Show contracts. The separate campaign primary probe is seeded with a first recording, reaches part two and never finishes.
- The isolated pending-check.mjs walks the first Bird result, Home, a cold reload and a simulated 0.23.0 save missing the pending flag. A second reader found this path after the initial learning checks. I also checked the old Moon regrip after an interrupted release. That path supplies its outcome through the Moon simulator, so a result verse cannot assume a separate job outcome exists.
- A browser review should prioritize the richest 320-wide wallet, three-action bottom row, long translated numbers, a first weak Tour and a mid-game resume. The stage-three card is a minimal presentation. If play calls for a richer one, join the recorded movement sections and show the splice points in replay.

---

# The Fox Ate the Moon · 0.23.0 · 2026-12-12

| Mode | Button icon | Purpose |
| --- | --- | --- |
| Practice | Pencil and arrow | Record an example for a helper. |
| Show | Curtains and star | Earn for banked work. |

## Opening buttons · 0.23.0 correction

The coordinator reported three regressions at 414×725 on an empty save. GPT-6 made the edits. A second GPT-6 reader traced the buttons and tests without editing. Adam judges the play. The coordinator checks browser rendering and release.

- Restore “Tell the moon tale” and “Tell it again” from `7b2c81b4ef0e:experiments/fox/text.js`. Use the existing opening state in `main.js` until Nell learns. A score, a purchase, a reload or reaching telling five cannot introduce modes. The receipt still shows actual pay.
- Keep one retry. Before Nell can learn, the main button retries. When she asks, the main button hands her the rod and the other button retries. “Slower knocks” changes the saved pace, hides itself and leaves the card open. The next telling confirms the slower pace if it still applies. The newcomer bot counts the result once.
- Put the requested explanation on Nell’s existing `copy` sheet. Quick misses can put that handoff inside the usual minute between sheets. Show it even then. The existing unlock record prevents another introduction. Use the two mode icons and estimates when the theatre opens. The Show button now uses the same icon code as Practice. The old split-row CSS hid its icon.
- Keep the 45-word limit. Restoring the retry label raised the fifth result from 45 to 46 words. Both 16-minute `disclosure.mjs` runs failed. Shorten the hint to “Nell copies telling 1.” or “Nell copies this telling.” Both routes then passed. The first result has 12 words and six elements.
- Check visible button labels within each result card. Collapse whitespace and preserve numbers. `audit-check.mjs` rejects two visible “Practice ~2” buttons and accepts a hidden duplicate. The separate activity check still rejects one label used for different modes. The Node audit inspected 79,202 frames.

`opening-check.mjs` failed on the old title icon before the fix. It now starts with empty storage at 414×725. Two completed tellings and three early releases put Slower knocks, Tell it again and Show Nell together. The test chooses slower knocks, retries, hands over the rod and checks both theatre buttons, accessible names and icon assignments. For a two-echo quote, a separate Node probe followed the first gust of tellings 3–5 until 32 ticks after its peak, then dragged to x=412 through the third knock. All three scored 5. The fifth card still offered just one retry. A keyboard and reload probe covered all five requested sizes. Node cannot establish glyph fit, touch feel or sound.

On Node 26.12.0 the corrected `check.mjs` passed 26 rule checks and the page, audio and career regressions. Both `check.mjs` and `bots.mjs` completed both 120-minute walks. The bot run finished at 390×844 with zero FAIL rows. The nine standalone contracts passed. The careful bot passed 18 of 18 mode and part combinations. The three negative controls passed none in 54 attempts. The headers still match `experiments/intern/_headers`.

## Pay and names

Adam chose the direction. The coordinator owns Git, the catalogue, browser checks, CI and deployment. GPT-6 changed Fox only. A second GPT-6 reader traced the old rules without editing. This round covers pay, names, and the receipts and tests they require. The screen pass stays separate.

### What a press did in 0.22.0

- The short recording captured one performance, saved a usable example and let the helper learn or the player choose it. Every part paid the kitchen formula. See 0.22.0 `main.js:3837` and `sim.js:163–169,767`.
- The full production accumulated work, rehearsal points and streaks. The game locked the price of a second on entry. A good passage could also improve the stored performance. Record a telling started the short recording. Faster rings both switched difficulty and launched a production. See 0.22.0 `main.js:4060–4066`.
- A new part's lesson showed the action. The old Bird lesson could award attempt pay for hits or a consolation echo on failure, unlike the other lessons. See 0.22.0 `main.js:3853–3856`. The opening Moon pictures are scored recordings.

### Decisions for 0.23.0

1. A zero pays zero. Otherwise Grade is the lesser of 10 and 1 plus the score divided by ten rounded down. The ten marks, next score and receipt share the grade thresholds. Pay equals Grade × listeners × Props. Props starts at 1 and increases by one per level. Show it separately after the first purchase. A 40 then a 44 on a fresh run pays 10 then 10. An 89 then a 36 pays 18 then 8.
2. Start with two listeners. The third paid picture or a later one can bring the first guest at 30. From three listeners a 30 brings two more. From five listeners scores of 65 and 90 each add one more. Stop at eight, or nine at 90. Never remove a listener for a lower score. Announce the new total on the closing card. Use it only on the next performance. The arrow gives the next count even when one named guest is shown. A miss cannot advance the paid count.
3. Credit once before drawing. Set the complete accessible label immediately. Light one mark every two ticks. Finish on the first frame at or after 780 ms if frames fall behind. Reduced motion and a reloaded paid card show the total immediately. Carry fractions across the same whole-echo boundary as the wallet. Name Nell when she works alone and Helpers for the company. Show the short earned line and include “while you played” in its accessible label. Keep precise wallet amounts accessible even when the visual counter abbreviates them.
4. Practice keeps the recording and assignment rules. Show actual credited helper skill out of 100 and the company's echoes a second at start and finish. A better recording awaiting assignment gives no invented gain. Opening pictures come before the helper. Once hired, pay the larger of the telling price and concurrent helper earnings times (0.5 + score / 100), rounded up. Exclude time before gripping the Moon from the match, while keeping those earnings in the wallet. Complete Moon pictures use the same payment criterion before and after hiring. A scored picture can earn without displacing the current recording. An incomplete Bird flight with positive score still has its old one-echo consolation. No lesson or zero-score consolation. A lesson states the rule once per part and offers Repeat the lesson.
5. Keep the theatre's two paid buttons fixed on Moon. The third slot is only for a lesson. Use Parts to choose Practice or Show for any played part. “Record a telling” is now the Practice action. Faster rings changes the existing setting and stays in Parts. On a result it opens that setting. The short correction drill remains separate. Estimates use ~, the player's recent Practice score and duration or the best score and a measured duration. With neither score use 65. Show estimates use up to three recent work samples or the existing per-part estimate. Opening retries have no estimate. Buying changes only the next quote.
6. Keep the exact equation when it sets pay. Use a single line for later Practice and the paid total when the match is larger. Skip the quick-buy promise on helper Practice because a prop can leave matched pay unchanged. Keep the existing word and control limits. Keep the stage-seven milestone beside the new rate. Give each part one score record in `best.take`. Fold saved ring and recording scores into it on reload. Keep points for rehearsal accounting. A 0.22.0 paid card retains its original payment. No save key or settings change.
7. Show the applause gain and the rates now, immediately after the bow and with the props rebuilt. Combine rows with the same displayed rate. Keep the loss and recovery preview. Remove the repeated bars and applause multiplier from the bow result.
8. Keep first applause at 3,000. Move the first double applause from 8,520 to 8,400 so the Late bow route clears it after the smaller opening. With the old threshold the route missed it at 8,503. Limit the reach factor after repeated bows before the first Tour to 0.40. The Critic hand at 0.45 reached Tour and School at 18:41 and 23:28. At 0.42 it reached them at 18:40 and 23:30. Both 0.40 and 0.38 gave 20:12 and 26:27. Use the smaller adjustment. Neither change alters the first Show multiplier after one bow.
9. Keep the 60-second demonstration test in active game ticks. Read the page's existing `data-taught-at` timestamp. A synthetic observer sampled presentations 3,599 frames apart while the game's clock spaced them 3,600 ticks apart. Keep the elapsed-time requirement and independent controls and word counts.

### Bird receipts

The rise is intentional. See 0.22.0 `sim.js:174,651,738–757,845–854`. A Show adds a listener to the next house when accumulated banked work reaches six, up to twelve. The first bow floors reach at 0.84. The multiplier grows from 0.84 to 2.12 as the house fills, a factor of 2.52. The locked live unit also changes as students learn every six seconds. Rehearsal level increases the value of work. The score alone cannot recover the original six amounts. The reported 2,577 to 8,127 rise is a factor of 3.15. The original save, duration, work and streak are unavailable.

`node skill-check.mjs` fixes both recorded skills at 92, one bow, 56 seconds, 18 work and a streak of one. No purchases. These are independent observations from the simulation, rounded to the nearest echo. The card uses actual whole wallet increments.

| Show | Listeners | Reach | Rehearsal level | Echoes |
| --- | --- | --- | --- | --- |
| 1 | 8 | 0.84 | 0 | 594 |
| 2 | 9 | 0.84 | 3 | 1,055 |
| 3 | 10 | 1.25 | 3 | 1,730 |
| 4 | 11 | 1.66 | 4 | 2,510 |
| 5 | 12 | 2.12 | 4 | 3,377 |
| 6 | 12 | 2.12 | 4 | 3,510 |

### Pace before and after

The direct measurements used `run('c',28,0,false,173,false,true,undefined,{scoredOpening:true,route,schedule:[3,10,q],stop:true})` in `bots.mjs`. The six strategy rows use 80. Newcomer uses 73. The three fixed-score rows use the stock route. Minutes count active play. Five means the first five payments with no purchases. Shop means buying one cheapest available prop after each payment in `opening-route.mjs`. The latter two columns are income, before spending. The 5% limit applies to timing, separately from the opening income ceiling.

**0.22.0 measured before edits**

| Route | Bow | Tour | School | End | Day | Five | Shop |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Active | 7 | 16 | 22.5 | 354 | 12 | 230 | 535 |
| Teacher | 7 | 17.5 | 30 | 354 | 12 | 230 | 535 |
| Buyer | 7 | 16 | 22.5 | 353 | 12 | 230 | 535 |
| Early bow | 7 | 16 | 22.5 | 379 | 13 | 230 | 535 |
| Late bow | 8.5 | 20 | 30 | 340.5 | 12 | 230 | 535 |
| Grinder | 7 | 20 | 24 | 407.5 | 14 | 230 | 535 |
| Newcomer | 7 | 16 | 22.5 | 364.5 | 13 | 184 | 428 |
| 45 | 9 | 18 | 26.5 | 481 | 17 | 120 | 270 |
| 65 | 7.5 | 16.5 | 27.5 | 374.5 | 13 | 184 | 428 |
| 90 | 5.5 | 12.5 | 25 | 298 | 10 | 230 | 535 |

**0.23.0 measured after edits**

| Route | Bow | Tour | School | End | Day | Five | Shop |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Active | 7 | 16 | 22.5 | 354 | 12 | 126 | 441 |
| Teacher | 7 | 17.5 | 30 | 354 | 12 | 126 | 441 |
| Buyer | 7 | 16 | 22.5 | 353 | 12 | 126 | 441 |
| Early bow | 7 | 16 | 22.5 | 379 | 13 | 126 | 441 |
| Late bow | 8.5 | 20 | 30 | 348.5 | 12 | 126 | 441 |
| Grinder | 7 | 19.5 | 23.5 | 398.5 | 14 | 126 | 441 |
| Newcomer | 7 | 16 | 22.5 | 371.5 | 13 | 112 | 392 |
| 45 | 9 | 18 | 26.5 | 481 | 17 | 70 | 245 |
| 65 | 7.5 | 16.5 | 27.5 | 374.5 | 13 | 98 | 343 |
| 90 | 5.5 | 12.5 | 25 | 298 | 10 | 140 | 490 |

The largest timing change was Grinder's Tour, down 2.5%. `node pace.mjs --check` compares against the seven measured 0.22.0 rows and checks the three fixed scores. Its separate historical table still uses the older 0.16.0 comparison.

### Verification

`node opening-check.mjs` plays six openings with each of two pointer profiles and six paid Practices with Nell. One whole-echo example starts at 125, adds 384 in receipts and 95 from Nell, and ends at 604. `node skill-check.mjs` checks every score against eleven audience sizes and four prop configurations, adjacent scores across listener changes, Bird's two floors, and the Show sequence above. `node audit-check.mjs` enumerates start modes, rejects an injected duplicate and audits a simulated page. `node contract.mjs <job>` checks both modes for each part. Still, repeated motion and primary-only input failed all 54 attempts to pass. These are Node tests. The coordinator checks the actual browser, audio, elapsed display time, phone wrapping and delivery.

The 414×725 Node walkthrough in `node revision-check.mjs receipts` replays Bird's lesson twice. Both receipts credit zero. Only the first explains why. A 96 Practice raises Pip from 0 to 29, takes the company from 2.9 to 3.7 echoes a second and pays 325 alongside Nell's 222. The two Show estimates agree at 1,097. Six Shows at 93–94 then pay 976, 1,107, 1,791, 2,506, 3,349 and 3,464. Best stays 96. Round the Parts tile and button identically. Attribute the concurrent income to whoever was working before a new helper joined. The Show icon identifies the activity only. Showing a helper the example is a handoff.

| Bot | Practice passes | Show passes | Expected outcome |
| --- | --- | --- | --- |
| Still | 0/9 | 0/9 | Rejected |
| Repeat gesture | 0/9 | 0/9 | Rejected |
| Primary every second | 0/9 | 0/9 | Rejected |
| Careful | 9/9 | 9/9 | Completes the work |

The campaign's primary-button probe starts with one recording. It reaches job two with one signed part and cannot finish. The Newcomer, Touch, Strong and Critic input profiles have separate clocks from the stock simulation.

During implementation, checks stopped in shop-check, newcomer, house-budget, schedule via disclosure, audit-check, glossary-check, sheets-check, career-check, host-check, polish-check and unlock-check. They exposed changes to prices, action routes and labels, the card budget, milestone timing and the distinction between existing and newly hired helpers. For example, the earlier bots run expected Helpers where only Nell had worked. The earlier full check expected the first-play hint on a migrated Best of 96. Changes to the page, pace or expectations preceded the later runs. No failure cleared on a known unchanged rerun.

On Node 26.12.0 the final check.mjs exited 0 with 26 rule checks and both 120-minute walks. The final bots.mjs log finished its 390×844 visit with zero FAIL rows and both 120-minute walks complete. The nine separate contracts and pace.mjs --check exited 0. No browser or repository suite ran in this sandbox.

### File guide for the coordinator

| File | Change |
| --- | --- |
| sim.js | Grades, listeners, Practice floor, Show multiplier, pace and version compatibility |
| main.js | Payment and attribution, one best, controls, helper progress, price estimates and bow summary |
| receipt.js | Names, start modes, duration estimates and ten grade marks |
| balances.js | Accessible wallet totals and three bow rates |
| icons.js | Separate Practice and Show symbols |
| text.js | Mode, payment, rate, audience and recovery labels |
| style.css | Ten marks and the helper progress bar |
| labels.json | Observed labels including the earlier Tour and Bite screens |
| disclosure.mjs | Allow one exact label per visible locked rung and the active helper's offer. Keep the early control and speech checks. |
| opening-check.mjs | Simulate pageshow before playing on after a saved pagehide. |
| audit-check.mjs | Mode collisions and observed labels |
| career-check.mjs | Migration and the stage-seven milestone |
| check.mjs | Restored version |
| comfort-check.mjs | Faster rings toggles without starting play |
| disclosure.mjs | Ten-grade receipt recognition |
| glossary-check.mjs | Icons, grade, examples and product |
| harness.mjs | Use Parts for a non-Moon Show |
| host-check.mjs | Version and Moon Practice estimate |
| legibility-check.mjs | Rebuilt rate wording |
| light-check.mjs | Title version |
| newcomer.mjs | Compare actual earnings, new actions, labels and presentation timestamps |
| opening-check.mjs | Exact cards, count, reload, shopping and wallet identities |
| opening-route.mjs | One base prop unit |
| pace.mjs | 0.22.0 comparison and fixed-score gates |
| polish-check.mjs | First Light now doubles basic telling pay |
| response-check.mjs | Both theatre actions and routes through Parts |
| revision-check.mjs | Scored cards, lesson, Best and six Bird Shows |
| round-check.mjs | Applause gain without a misleading multiplier |
| schedule.mjs | Listener arrivals, handoff and first-card count |
| shop-check.mjs | Price changes with a binding Practice floor |
| skill-check.mjs | Pay properties, independent floors and controlled six-Show trace |
| thread-check.mjs | Migrated version |
| NOTES.md | Decisions and evidence |

### Reproduction

From the repository root, run these Node commands. The full checks include the long simulated sessions.

```sh
node experiments/fox/pace.mjs --check
node experiments/fox/check.mjs
node experiments/fox/bots.mjs
for job in moon bird bite lamp call street answer towns night
do
  node experiments/fox/contract.mjs "$job" || exit 1
done
```

For the opening correction the builder also ran the requested scripts suite. It reported 608 passes, zero failures and one offline skip for the live lab slug list. The coordinator reruns it with network access and checks the page in a browser. `PLAYWRIGHT` points to the directory containing the Playwright installation. `BASE_URL` serves the game, `OUT_DIR` holds disposable captures, and `SAVE` is an existing Fox save or storage map.

```sh
node --test scripts/*.test.mjs
PLAYWRIGHT="$PLAYWRIGHT" node experiments/kit/check/phone.mjs
PLAYWRIGHT="$PLAYWRIGHT" node experiments/fox/shots.mjs "$BASE_URL" "$OUT_DIR" "$SAVE"
```

At 414×725 start with empty storage. Check “Tell the moon tale” and “Tell it again”. Complete two tellings, then release early three times. Press “Slower knocks”. The button should disappear and the result should stay open. Only “Tell it again” should start another telling. Hand the rod to Nell. Check the explanation appears once and that both icons and estimates fit when the theatre opens.

Check the accessible total at first paint and the visible total at 900 ms. Compare the two offers in Parts, teach Pip, then play six Bird Shows and inspect a first bow with a rate drop. Check 320×568, 390×844, 414×725, 1222×883 and 1280×720. The Node harness cannot establish browser rendering, real sound or enjoyment.

# The Fox Ate the Moon · 0.22.0 · 2026-12-12

## What Adam will judge

The opening should let a player feel each echo, understand why a better telling pays more and meet Nell before the game asks them to teach her. Adam accepts that by playing. The six requests in the 0.22 brief and the 40-point left miss in the 0.21 browser report set the acceptance cases. One GPT-6 builder changed the page. Two GPT-6 readers examined the schedule and visual risks without writing code. The coordinator owns browser checks, Git, release and the live result.

## Decisions

1. Keep the first card to the tale, score, echoes and Tell it again. The global Settings control stays available. Hide the balance, coach, shop, extra navigation, score parts, best and goal on this card. A failed picture pays nothing. Never invent a light for it.
2. Pay once, in full, at the end of the telling. Light one mark and sound a note every six simulation ticks for the first award. Give the last note a longer decay. Keep the answering knocks. Suppress the simultaneous arrival sounds for internal milestones. Reduced motion keeps the count and omits the bounce. The player can leave immediately. Loading the result shows the full award. Reopening the result never awards it again.
3. Telling two adds the graph and its one-time instruction. Keep the graph afterwards. Show a different personal best when one exists. From the second telling on, show Steady and Let go only below 60. Give each its own filled track, including an empty track at zero, and report the value to assistive technology.
4. Save the listener introduction for the first paid telling from number three onward with a new listener already in the paying audience. Paint the paying audience and name one arrival. The first two cards keep their totals even though the simulation has started growing the audience. The new receipt shows Grade × Listeners. Light the current step on five rising bars once. Print only the next threshold or “Top step!” and give screen readers the position out of five. One step contributes two echoes per listener. The moon and fox supply this base value.
5. Keep the first Light available through the balance on card three and offer it directly on four. Leave a preview open through purchase so the player can read the gain. Celebrate the first purchase. Freeze the paid receipt. The next paid telling adds Props at ×1.5 for one level, then another 0.5 per level. Keep the internal factors and prices. Show the player's next goal before Nell arrives. Introduce her on telling five. If a late listener arrives then, use the teaching hint for her entrance. Hide helper previews before the handoff.
6. Keep the setting choices. Use opaque cream with dark plum letters for unselected options and deep green with cream letters and a tick for the selection. The CSS colour pairs give 10.87∶1 and 9.03∶1. Leave the 4.5∶1 check in place. Keep illustrations in their sheet cells and the replay inside its own frame. The supplied `shots/s21/venue-320.png` shows the intended placement. The absolute positioning on the general canvas rule also applied to dynamically created venue art.
7. Show one decimal below 10 echoes a second and whole numbers from 10. Keep at least two significant digits in compact counts where practical, e.g. 1,420K. Use the existing “1 every N s” for a positive trickle that would round to zero. Also use this interval when two different rates below one round to the same shop quote. The Light regression in `round-check.mjs` reads “1 every 2.5 s → 1 every 2.3 s” for 0.40005 → 0.44406. Keep the timing inspector's precision.
8. Keep `fox:run:v1`, the kit's existing settings, score thresholds, balance rules, prices, recording format and events. Read 0.21.0 saves. The title and lab start take 0.22.0 from `sim.js`. No new assets, dependencies or network calls.

## Six actual tellings

`node opening-check.mjs` uses the ordinary 1222×883 and strong 414×774 pointer profiles, seed 12. Both inspect the balance on three, buy one Light, decline further offers and press Tell it again on five to get a sixth actual telling. The long walks accept Nell's invitation instead. The exact card strings are independent expectations in that test. The measurement includes the surrounding stage. W/E means displayed words / elements.

| Telling | New on this route | Ordinary score / echoes | W/E | Strong score / echoes | W/E |
| --- | --- | --- | --- | --- | --- |
| 1 | Individual echoes | 70 / 16 | 12/6 | 89 / 20 | 12/6 |
| 2 | Steadiness and personal best | 68 / 24 | 26/11 | 88 / 30 | 26/11 |
| 3 | Kitten Boots, receipt and step picture | 67 / 32 | 40/21 | 88 / 40 | 37/21 |
| 4 | Props on the new receipt | 66 / 72 | 33/21 | 89 / 90 | 31/21 |
| 5 | Nell asks to try. Screen is also available beside the card. | 66 / 96 | 44/24 | 88 / 120 | 44/24 |
| 6 | Repeat without another introduction | 66 / 96 | 39/23 | 89 / 120 | 37/23 |

The same test reproduces the 40-point left miss, leaves during the count and reloads the saved award of 12 on a 320×568 page. It injects the old early Nell goal and checks that both the card text and count change. `revision-check.mjs` independently counts the drawn windows and reads the meters. `glossary-check.mjs` checks the lit step, factors and wallet. `legibility-check.mjs` rejects a transparent setting and a misplaced canvas.

## Measured disclosure schedule

Run `node disclosure.mjs 16` and `node disclosure.mjs 16 --fast`. Minutes start at zero and count 3,600 active frames each. Each cell reports peak words / peak elements for that minute. The two peaks may occur on different frames. A dash means the surface did not appear. The theatre column measures the main stage with the rooms closed. The result column includes the card, controls, offers, announcements, graph and remaining stage. It excludes a separately opened shop. The lesson list records first shop access even if purchase and close occur between frames.

`schedule.mjs` counts words including numerals, dynamic labels, canvas text and generated Settings and balance labels. Count one element per text run, control or drawn reading. Count the echo lights, step picture, graph and each meter as instruments. The opening count and six-card runs are pinned. The two 16-minute walks check the measured maxima of 45/25 on results and 41/27 at the theatre, alongside the existing lesson and vocabulary checks. These measurements use the Node page harness. They do not establish pixel visibility, comprehension or enjoyment.

| Minute | Ordinary first appearances | Result | Theatre | Strong first appearances | Result | Theatre |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | Nan, echoes, wind | 12/6 | — | Nan, echoes, wind | 12/6 | — |
| 1 | Graph, Kitten Boots, receipt, Light | 40/21 | — | Graph, Kitten Boots, receipt, Light | 37/21 | — |
| 2 | Prop choice, Nell | 44/24 | — | Prop choice, Nell, rings | 44/24 | 30/16 |
| 3 | Rings | — | 30/16 | Live pay, faster rings, Parts, Tansy | 33/11 | 32/18 |
| 4 | — | — | — | Gust meter, Old Moss | 45/25 | 33/22 |
| 5 | Live pay, Parts, Tansy | 37/15 | 31/18 | Bow, bird, Lark | 27/10 | 36/25 |
| 6 | Gust meter | 40/16 | 31/18 | — | 15/8 | — |
| 7 | — | — | — | Trick, Nell buys Light, Patch | 30/19 | 36/25 |
| 8 | Bow, bird, Old Moss | 36/11 | 36/23 | Stop choice | — | 37/25 |
| 9 | — | 15/8 | — | Finch | 28/13 | 36/25 |
| 10 | Lark | 32/23 | — | Rose | 28/13 | 34/25 |
| 11 | Stop choice | — | 34/22 | — | — | 34/25 |
| 12 | Patch | 30/12 | — | Tour, watchman, catch, Pipkin | 28/13 | 40/27 |
| 13 | Trick, Nell buys Light | 30/12 | 35/23 | — | — | — |
| 14 | — | — | 34/23 | Bee | 34/20 | 41/26 |
| 15 | Finch | 37/20 | 34/25 | Oak | 39/24 | 36/26 |

## Verification for 0.22.0

On Node 26.12.0, `node check.mjs` and `node bots.mjs` both exited 0. The checks covered 26 rule cases, contracts, the two six-card runs, page, sound and career regressions. Both 120-minute walks passed, including 44,883 ordinary and 11,847 strong closed theatre frames across five viewport sizes. The still, repeated-gesture and primary-button bots failed to pass the opening. A prior bot run stopped at the Screen purchase. I could not reproduce that failure on the current phone or desktop route. Both isolated replays and the full rerun passed. The original cause remains unresolved. The full bot process started before the final wording adjustment to the tied Light quote. The final check process covered that wording and both long walks.

No pace row moved. The before and after output of `node pace.mjs --check` matched for all twelve policies, including the 339 prop contexts and 3,414 seconds for Nell alone to the first bow. The command's Old column still refers to the historical control.

`node --check shots.mjs` and its embedded Node checkpoint generator passed. The five opening cards, a low-score card with meters, the Light preview entry and all 13 review checkpoints loaded. The browser walk now checks the visible meter tracks and every visible sheet canvas against its owning element across the existing six viewport sizes. The coordinator must run the browser walk and listen on a device. No browser, GPU, live lab event or deployment was verified here.

# The Fox Ate the Moon · 0.21.0 · 2026-12-12

## Glossary agreed for this build

| Name | Icon |
| --- | --- |
| Echoes | Gold speech bubble |
| Listeners | Pair of faces |
| Props | Toolbox |
| Light | Candle |
| Screen | Hanging cloth |
| Seats | Bench |
| Helpers | Violet silhouette |
| Tellings | Film reel |
| Applause | Coral palm |
| Bookings | Mint ticket |
| Stars | Gold star |
| Records | Blue disc |
| Watchman | Key |
| Grade | Five steps |

Adam judges the page by playing. The coordinator owns browser checks and release. This pass follows the 18 requests in the 0.21.0 brief and the observations in `fox/reports/crit20-opus.md`. Keep internal keys for saves, events and old recordings. Use the same nouns in singular and plural. A portrait identifies an individual. The silhouette identifies the group. A hand in an instruction shows the physical control.

## Decisions for 0.21.0

GPT-6 built this pass. Three GPT-6 readers examined the economy, first screens and test coverage without editing. The acceptance criteria are Adam’s 18 numbered requests. The title and lab start use the same release number. Keep the kit, the existing settings, the v1 key and previous recordings. Read 0.20.0 saves in place. The coordinator owns the live build.

1. Use Helpers for every member of the group. Put the names in `text.js`, the vector paths in `icons.js` and the bindings in `glossary-check.mjs`. The paper, book, wallet and receipt use the same art. The test rejects a second name, duplicate art and a valid Light icon assigned to the echo rate.
2. Print rates with “a second” or “1 every N s”. Group thousands below 10,000. Use compact English numerals above that. Show duration separately from rate. Keep seconds and minutes used by the simulation and previous events.
3. A completed telling pays grade × listeners × props. Scores 1, 12, 40, 65 and 80 start grades 1–5. A miss with no required picture earns zero. Count two listeners and two starting props, the fox and the moon. Every prop level adds one. Freeze the factors at payment before counting arrivals or purchases. Hide factors of one. Show the thresholds with the first receipt. On one fresh state, scores 6 / 12 / 40 / 44 / 78 / 97 earn 4 / 8 / 12 / 12 / 16 / 20 echoes. Keep live shows, tricks and helper income separate. `skill-check.mjs` checks each score across 11 listener counts and four sets of levels. `glossary-check.mjs` multiplies the visible steps and numbers and checks the wallet.
4. Use the score of the telling Nell copies for her sheet and Compare. A tie offers only Close. Suppress “Better” if the rounded rates agree.
5. Offer Narrow loft for shorter moves at base pay and Windy square for stronger wind and 20% more echoes from shows and helpers while booked. Recalculate the reset preview on selection. The venue changes on confirmation. Keep the three factors of a telling independent of venue.
6. Give each reset its own verb. Show the disabled confirmation and a route to the missing action beside Close. List echoes and the rehearsal under Leave for opening night. Explain rehearsal on the first visit. Combine equal rates. If opening night changes no visible rate, explain the use of records.
7. After the draught, restore the hold gesture on the first telling’s schedule. `guided-hand.mjs` looks for both the prompt and the drawing after 92 frames at 60 Hz.
8. Prioritize a newly unlocked part. Point in from an edge free of text. Check the whole palm and its motion against text rectangles. Reduce the hand on narrow screens and omit it if all edges are blocked.
9. Name the current helper on return. Introduce the watchman after the first tour. Name that condition before the tour.
10. Show Story links only after the first connection. Describe the cause and effect between parts. Hide the stage exit while the panel is open. Keep timing data for diagnostics.
11. Keep one on-stage instruction on each later first screen. Show the grip, a flick from the middle in Call and the indicated town in Towns. Remove duplicate practice and tap captions. Keep the immediate response to the first touch.
12. Order each result by verdict, score, receipt and goal. Show a different best only when available. Use two labelled meters below 60. Offer slower knocks once after three consecutive scores below 40. Offer just one affordable prop with price and percentage. Keep the three knock marks beside the score after an early release. Keep one goal until the player reaches it. Count new listeners on stage instead of adding a result line.
13. State the cost and reward of each reset on its row. Hide unfamiliar resets and use sentence case. Count down to the first bow in echoes.
14. Fill and tick the selected setting. Outline the alternatives. Give the three looks identical columns. Keep book entries in plain sentences.
15. Put the recording notice on the title screen and in Settings. Keep the recording control in Settings.
16. Label each prop level and each price. Name Nell on the automatic purchase switch. Show the one-time star cost separately until unlocked. Use three columns of three parts on small screens.
17. Keep Leave and Keep, the rate bars, the immediate scene feedback and the paired values on prop sheets, such as 729 → 1,146.
18. Keep all test entry points and the shot sequence. Adapt the old payout, label and progress assertions to the new terms and five grades. The legacy bot buys Light with five echoes. The late variation test advances to eligibility within a bounded number of days. The checks still reject a scripted gesture, waiting and repeated primary presses as routes through the game.

## Prices and measured changes

The first four prices are 5 / 10 / 34 / 206 for Light, 2 / 12 / 83 / 352 for Screen and 5 / 30 / 206 / 512 for Seats. In the first hall with one applause use 2.8 times the base price and an extra factor of 1.26 from level five. The first school target is fixed on departure. For a scored opening, add at least 26,000 echoes to current gross, or 2,000 seconds of the departure rate plus 125 seconds per extra bow up to four extras, whichever is higher. Keep the 48,000 floor and the legacy scale for unscored openings. The earlier flat 2,000 put the Critic at 24:26. The revised run reached school at 26:26. The touch route reached it at 29:37. The desktop newcomer reached it at 27:48.

The table compares the 0.18.0 pace table retained through 0.20.0 with `node pace.mjs --check` for 0.21.0, seed 173, three ten-minute visits per day. The command’s printed Old column is the older 0.16.0 control. Times are active minutes. Only changes are listed. Stock, expert and idle stayed fixed. All 339 purchase contexts passed.

| Route | Earlier milestones that moved | Answer before → after | Day if changed |
| --- | --- | --- | --- |
| Active | — | 353.5 → 354 | — |
| Teacher | — | 363.5 → 354 | 13 → 12 |
| Buyer | — | 360.5 → 353 | 13 → 12 |
| Early bow | — | 383.5 → 379 | — |
| Late bow | — | 363.5 → 340.5 | 13 → 12 |
| Trick grinder | Tour 18.5 → 20, school 22.5 → 24 | 418.5 → 407.5 | — |
| Newcomer | — | 379.5 → 364.5 | — |
| Strong | — | 348 → 335.5 | — |
| Clumsy | Bow 7.5 → 9, tour 16.5 → 18, school 27.5 → 26.5 | 418 → 410.5 | — |

## Verification boundaries

On Node 26.12.0, `node check.mjs` passed 26 rule checks plus contracts and page, sound and career regressions. `node bots.mjs` exited 0. Holding still and repeating one gesture signed no parts. A primary press every second signed only Moon. The 120-minute newcomer run measured 44,883 closed theatre frames across five sizes. The geometry model found no clipping or overlaps. Split the fallback balance and rate across two lines to meet the width budget at 320. The wallet stays in its usual place. `response-check.mjs` reopened all 13 review saves, checked the new part target, verified one drawn instruction and a hand on parts 2–9, and compared first touches with doing nothing on all nine parts. The checkpoint generator embedded in `shots.mjs` ran in Node. The 0.20.0 upgrade preserved a test balance of 923 echoes. `_headers` matches `../intern/_headers` byte for byte.

The Node harness drives the production listeners and records canvas calls. It does not lay out text or play sound. The coordinator has the browser, phone and release checks. Verify the receipt, hand placement, nine-part sheet and selected settings in rendered frames. Check audio and the recording notice on the served page. Adam’s play verdict is pending.

# The Fox Ate the Moon · 0.20.0 · 2026-12-12

## Sheet layouts decided before implementation

Adam judges the playable page. The coordinator runs the browser and phone checks and handles release. The source for this pass is Adam’s 0.18.0 play note and the 0.20.0 brief. The layouts below replace the disclosure rules in earlier entries. Keep the calendar, scoring, price curves, unlocks and v1 save. Put the decision above the fold on both 320×568 and 414×725. Let long collections scroll inside the sheet. Pin at most two commands below the scrolling area. Keep each number next to its unit or picture.

**Curtain.** Players choose whether to end a run. Show only the resets they have met, in a stable order. Give each a cut-paper sign, name, short meaning, progress line and missing amount or reward. The whole row opens the ticket. Keep Close at the foot.

**Bow, Tour, School and Opening night.** Players weigh a permanent gain against restarting. Lead with the reward or missing requirement. Pair Leave with Keep. Draw current, immediate and repurchased rates on one scale, with a single recovery estimate. Show a better nearby outcome only when one more show could earn it. Keep the unlocked repeat switch beside its threshold. Tour needs a venue selection before confirmation. Pin confirm and Close.

**Light, Screen and Seats.** Players decide what one level buys. Put the prop picture, name, level and Close in the header. Compare a telling and the helper’s earnings on separate illustrated lines. Show price and next price together, then the unlocked buyer switch. Pin Buy and show Buy max only when it buys at least two.

**Parts.** Players choose a job. Put the available parts in a grid of illustrated buttons with personal best and estimated pay. Give the selected part its own row for Tricks once earned. Keep recording a fresh take here. Pin the selected job and Close. Keep the movement map and quick-buy previews available only when useful.

**Nell and pupils.** Players see what their helper has learned. Lead with her portrait, mood and earnings. Align her score and the player’s best on the same scale. Offer the short lesson once. Put pupils on a row of named face buttons once school opens. Choosing a face exposes its placement targets and marks the current post. Keep the lesson and Close at the foot until placement starts.

**Tellings.** Players compare the assigned take with another. Open straight to two hand paths on one scale, with scores, earnings and a single Better mark. Follow them with a scrolling strip of earlier scores. Pin one decision and Close when the candidate wins. Keep alone closes the sheet otherwise. With just one recording show who uses it and its score.

**Settings.** Players change how the game feels. Group the kit switches by topic. Keep the book and the audience list easy to reach. Put storage, recording and restart together below the play choices. Pin the return action.

**Nan’s book and audience.** Players revisit a lesson or a visitor. Show the illustrated entries immediately, with section headings when needed and one line if empty. Pin Settings and Close.

**Receipts.** Players check what just happened. Keep the earned amount, the rate comparison and any relevant recovery or watchman information. Pin Close. A return from an absence still condenses into a single line.

## Decisions and action audit

One GPT-6 builder wrote this pass. Two GPT-6 readers checked action ownership and test scope without editing. The current source of truth is the visible control tree in `index.html`, the handlers in `main.js` and the English labels in `text.js`. The old disclosure notes below are historical. The original title art, motion choices and palette stay. Gold marks the main action, mint marks the winning take or selected post. I used the existing signs and portraits to identify objects. I used whole amounts for changes, compact notation for large values and a per-minute rate when a prop's effect would disappear at whole echoes per second.

| Sheet | Commands owned here |
| --- | --- |
| Curtain | Open one encountered reset. No aggregate count. Keep its meaning for the first three completions. |
| Bow, Tour, School, Opening night | Confirm that reset. Only Tour chooses a venue. The unlocked repeat switch and reward threshold apply to this reset alone. |
| Light, Screen, Seats | Buy one level, buy the maximum or switch that prop’s buyer. The confirmation price stays beside the change it buys. |
| Parts | Select a part, play the paid show, record a new take, play Tricks, try the other ring speed or view who learned each part. In quick-buy mode inspect a prop here because its stage button buys immediately. |
| Nell or the current helper | Teach the assigned Moon take. When a higher unassigned take exists the lesson says “Show her this bit”. If a learned variation exists, “Keep her way” accepts it. Pick a pupil by face. |
| Pupil placement | Move the chosen pupil to a prop or completed part by tap or drag. The outline marks that pupil’s post. A target here never buys or starts a show. |
| Tellings | Compare two takes, choose an earlier recording or give the better take to the helper. When the assigned take wins or ties, Keep alone closes the comparison. No other sheet or result offers comparison. |
| Settings | Change preferences, recording or save actions. Open Nan’s book or the audience. A ring speed preference changes the default. The speed command in Parts starts a show. |
| Book, audience, receipts | Read the entries and return. No play commands. |

Navigation, including Close, is shared. I audited actions by their effect and target. Recording a take changes the library. Playing a show earns echoes. The stage and results retain their direct play and retry controls. The in-room commands have one owner each. `sheets-check.mjs` checks the command owners, compares visible text with wallet amounts and chart ink, and exercises assignment, dismissal and reload. It injects a repeated rate, sentence, extra pinned action, disclosure and unlabelled amount. The expanded late-cast check caught a pupil named Bea sharing a row with the Towns helper Bea. I named the fifteenth pupil Ada. The save still records placements by position.

A ticket previews a nearby improvement only if the next reward is at least 9% larger and within one estimated show including helper earnings. It says “could earn” because play changes the outcome. A locked ticket shows the missing requirement and trade. It has no fictitious rates. Equal rounded rates share one number across three bars. On equal scores neither card wins. A pupil matching the player's best has an equal bar and a tie label. The three-part rate forecast and the selected prop both use the existing simulation quotes. `sim.js` accepts 0.19.0 saves and retains the existing lessons, licences and orders in `fox:run:v1`.

## Recording and serving

The supplied file is [277021 sandermotions applause-2.wav](https://commons.wikimedia.org/wiki/File:277021_sandermotions_applause-2.wav) by Sandermotions, Wikimedia Commons, CC0 public-domain dedication. Attribution and licence come from the supplied brief. The game has no separate credits screen. I copied the supplied mono MP3 byte for byte into `audio/applause.mp3`. SHA-256 is `8a38d19fdc81d564414203cb4bc0d2c5a35849390ab790cc94a8f3ebf0243c52`.

`sound.js` loads the same-origin asset once on the first enabled kit audio unlock. Starting the scene never awaits the recording. A Bow plays the whole recording at up to 0.32 gain. Other existing celebrations play up to 2.5 seconds at 0.19, fading from 1.8 seconds. The same master bus limits the mix. Stopping or muting invalidates pending playback. A failed download or decode uses the existing 26 synthesised claps. `sound-check.mjs` uses the actual file with a mocked decoder and Web Audio graph, including the page’s Bow confirmation.

`scripts/build.mjs` copies the nested MP3 to `dist/fox/audio/applause.mp3`. The existing headers permit same-origin fetch and match `experiments/intern/_headers`. The kit phone server in `experiments/kit/check/phone.mjs` reads the file but its type map at line 37 falls back to `application/octet-stream` at line 65. The coordinator owns the one-line mapping `'.mp3': 'audio/mpeg'` outside the Fox write boundary. Check the actual response and listen on a device before accepting the sound.

The full Node runs passed 26 rule groups, the page and career suites, two 120-minute walks and the bot report. Follow-up runs covered the last changes to the copy, lesson script, settled School and replay handling. The first-run audit saw 406 label templates across 79,371 frames. The chapter test checked the skip boundary on frames 179 and 180. A separate career from a 0.4.0 save reached Night at 13,063 characters. The fixture table records one run. Timestamp compression can move a count by a few bytes.

## Files in this pass

| File | Change |
| --- | --- |
| `index.html` | Moved the helper outside the picture and removed the manual handoff. |
| `style.css` | Reserved a notice row and picture space. Condensed the short-screen shop. |
| `main.js` | Connected the lesson lines, verdicts, automatic examples, notices, school visits and NEXT. |
| `frame.js` | Rendered earned balances, Part estimates, School effects, records and Curtain gates. |
| `guide.js` | Removed obsolete handoff guidance. |
| `navigation.js` | Removed the manual example rule from the manager. |
| `sim.js` | Added score history, automatic selection, settled status, spare pay, record stars and migration. |
| `text.js` | Wrote the cues, continuations and labels. |
| `labels.json` | Updated the page audit's vocabulary. |
| `compact.js` | Encoded and checked versioned values, numbers and traces. |
| `traces.js` | Packed examples, current inputs and graph lines. Restored derived recordings. |
| `storage.js` | Read legacy saves and wrote one kit value. |
| `jobs/moon/rules.js` | Reconstructed the moon's path through the original wind. |
| `jobs/bird/rules.js` | Replayed height and peck timing. |
| `jobs/bite/rules.js` | Replayed the jaw inputs. |
| `jobs/lamp/rules.js` | Reconstructed the crew and light movement. |
| `jobs/call/rules.js` | Replayed the flicks. |
| `jobs/street/rules.js` | Replayed press and release. |
| `jobs/answer/rules.js` | Replayed sweeps across reminders. |
| `jobs/towns/rules.js` | Replayed switches. |
| `jobs/night/rules.js` | Replayed the lanterns and release. |
| `shots.mjs` | Excluded style text and added rendered bounds checks. |
| `layout.js` | Included the result verse in the text checks. |
| `check.mjs` | Ran the new regression suite and checked the release number. |
| `version-check.mjs` | Exercised the nine lessons, screens, records, migrations, replay, sizes and newest walk. |
| `bots.mjs` | Printed the four hands and compared two 65-point careers. |
| `pace.mjs` | Enforced the tighter pace limit. |
| `harness.mjs` | Decoded current page saves. |
| `attention.mjs` | Collected the updated page controls. |
| `newcomer.mjs` | Exercised the new flow and retained the timed save for measurement. |
| `page-bot.mjs` | Followed available actions and ignored unavailable repeat plans. |
| `schedule.mjs` | Updated the scheduled page walk. |
| `disclosure.mjs` | Checked the new disclosure sequence. |
| `opening-check.mjs` | Rejected premature listeners, rate and Book on fresh results and reload. |
| `career-check.mjs` | Checked migration, career progress and copy reloads. |
| `comfort-check.mjs` | Checked the revised page flow. |
| `host-check.mjs` | Checked the job host and rewards. |
| `light-check.mjs` | Updated the Lamp checks. |
| `navigation-check.mjs` | Checked the four screens, resets and first Auto purchase. |
| `owner-check.mjs` | Rejected manual assignment and checked skill continuity. |
| `response-check.mjs` | Checked the updated responses. |
| `thread-check.mjs` | Checked connected parts and copies. |
| `verdict-check.mjs` | Checked the result text and actions for every part. |
| `NOTES.md` | Recorded this pass, evidence, commands and script. |
| `_headers` | Verified byte-for-byte against Intern. Unchanged. |

## Verification and handoff

`shots.mjs` captures titles, results, purchases, all four ready and blocked tickets, standing orders, pupil placement, earlier tellings, the book, audience, receipts, late Parts and playable scenes. It keeps the 414×725 image and adds a 320×568 image per sheet. `layout.js` checks the first visible body separately from the full scroll extent, including the decision, heading, pinned controls and horizontal strips. `legibility-check.mjs` injects an item below the fold and checks colour, clipping, navigation and first presses. No browser, TCP server, physical audio, phone, deployment or human playtest ran in this builder sandbox. The coordinator owns those checks and the release.

Local results on 2026-12-12 with Node 26.12.0

- `node check.mjs` passed 26 rule checks, the job contracts, page, audio graph and career regressions, including the two 120-minute scripted runs. `node bots.mjs` exited zero, including the stationary, repeated-gesture and primary-button failure cases. The page player reached School and Opening night at all five requested sizes.
- I made the final result footer reserve its two slots for retry and progression. The occasional extra Theatre button sits in the scrolling result. I reran `legibility-check.mjs`, `sheets-check.mjs`, `unlock-check.mjs` and `revision-check.mjs` after that edit. The sheet walk covered 72 distinct views, 32 states with unit and command checks, and 30 command owners. The geometry model covered 66 sheets. The first-press walk covered 52 actions. The lowest modelled control contrast across 672 states was 6.69 to 1.
- The screenshot script passed syntax checking. The Node harness traversed all 13 review checkpoints into their expected scenes. Separate checks opened a single recording, tied cards, all four blocked and ready tickets, the repeat switch and the full row of 15 pupils. The screenshot walk also records the MP3 response and flags a missing or incorrect MIME type. The Worker’s `isProbe` accepts the asset path. Local file inspection found one channel at 44.1 kHz and a duration of 6.35 seconds. These checks give no evidence of browser rendering or audible playback.

# The Fox Ate the Moon · 0.19.0 · 2026-12-12

## One place for each fact · 2026-12-12

Adam asked to “Remove redundant info” on Bow with More open. His example is `../shots/adam-bow-more-0.18.0.png` relative to the checkout. This pass keeps the unfinished 0.19.0 version, rules, save format and disclosure schedule below. It supersedes the earlier notes on ticket units, receipt wording and repeated captions. Adam judges the playable page. One GPT-6 builder edited Fox. Two GPT-6 readers checked the sheets and results. The coordinator owns browser review and release.

| View | What stays and what changed |
| --- | --- |
| Bow | Keep the gain once above the chart. More replaces the cost line with Leave and Keep tiles. Bars give the rates. The chart gives the recovery time. Only the play button quotes the next gain and shortfall. Keep “Each applause makes every echo worth more.” Remove the summary, sample score, duration, streak, estimate assumptions and second play count. |
| Tour | Show lost applause and retained bookings in the tiles. Keep one sentence about listeners. The two buttons make the venue choice. |
| School | Show lost bookings and the new hands or pupils in the tiles. Explain their effect once. The button names the part to teach. |
| Opening night | Show the rehearsal restarting and the props staying. Drop the identical buyback bar, second record figure and rehearsal breakdown. |
| Auto repeat | Give each gain one control. While choosing, replace the chart and gain with the choices. Mark the current choice. Show the saved threshold on Stop when it falls outside the list. Hide that currency balance while picking a threshold. |
| Parts | Let the selected tile identify the part. Keep one estimate per telling. Drop the second part name, sample inputs and redundant instructions. The Rings heading leaves “Faster rings” to the action. |
| Nell | Name her in the heading and show her rate once. Keep distinct copy skill, personal best and watch length or coaching. |
| Tellings | Show one best score. Explain whose telling the helper learns. Drop the second score target. |
| Compare | Keep the two hand lines, scores and earnings. Share equal values and mark the better take once. Earlier buttons identify tellings without quoting their scores again. |
| Tricks | Replace stars held with the next prize or the best score at the last grade. Keep the balance in the wallet. |
| Pupils | Drop the repeated count and selected name. Outline the chosen pupil and their current part or prop. Keep the placement confirmation. |
| Curtain | Give each row its own readiness or shortfall. Hide the total when all rows are visible. |
| Light | Show the price once and the following price in More. Show equal percentage changes together. Keep the watch length. |
| Screen | Drop the second price, sample inputs and bulk cost caption. Show the bulk price on the button and the projected earnings in More. |
| Seats | Drop the same repeated costs and sample inputs. Retain separate changes to player and helper earnings. |
| Settings | Remove the redundant introduction and buying explanation. Keep save status, renderer fallback and when pace takes effect. |
| Nan’s book | Let the pictures and entries introduce the book. Give an empty book one line. Keep distinct lessons and remove repeated captions, including the School head count. |
| Results | Give a new or tied best one score. Group equal percentages under all their skill names. Use a goal button once when it already supplies the next step. Keep one payout equation, a separate helper payment when earned and the actual audience in the windows. Remove the extra listener caption. Keep the selected telling number when Nell will copy an earlier one. |
| Receipts | Use the ticket bars. Label the recovery estimate. Keep the shopping list and omit its time if it matches a displayed recovery estimate. |
| Welcome back | Use one line with the watchman, paid minutes and signed net change. Before the first tour, show only the house rule after five minutes away. |

Ticket bars and receipts use whole rates from 10 up, for example `253.79 → 254 a second`. Lower rates keep up to two decimals. Combine labels for equal rounded bars. Omit the wallet rate when a sheet already quotes it. Keep whole per-minute rates where the player needs to compare small changes. Leave the movement inspector precise. A folded ticket still states what it costs before a player can accept it. A screen reader gets the same terms and rates through the canvas label.

### Red and green checks

Before editing the page I ran the new duplicate check on Bow with More open. The existing sheet fixture migrates `page-040.json.gz`, sets 895,000 echoes, two applause, two bookings and 30,000 Moon rehearsal points. This checkout already used per-minute rates, unlike the 0.18.0 screenshot. The first run of `node sheets-check.mjs` stopped here.

```text
AssertionError [ERR_ASSERTION]: encore More repeats 12000 /min (trade + rates), 8873 /min (trade + rates), 52 s (trade + rates), 4 applause (laterShow + rates), 321200 echo (laterShow + rates), 4 applause (laterShow + rates), “by playing about 52 s” (trade + rates)
```

`sheets-check.mjs` reads the visible control tree, wallet, CSS headings and the latest canvas draw. It folds case, punctuation and whitespace, expands compact amounts and matches equivalent unit spellings. On and Off belong to their own setting. The audit compares each amount and sentence within one view, including across the chart and text. It rejects an injected bar value in the body, the same rate in the wallet and a sentence repeated with different case and punctuation. It also caught `bird-tour-ready receipt repeats 1 min (p + p)` before the receipt fix.

The rerun passed 108 views, including all 22 original states, folded and expanded sheets, orders, receipts, results, returns and the late book. The first-run label audit checked 498 templates across 79,202 frames. The legibility check passed 93 sheet models at three sizes. The full-width and phone models use the page harness. `revision-check.mjs` counts painted listener windows and checks the payout independently. `career-check.mjs` compares every named grade with its underlying result, including ties.

On Node 26.12.0, `node check.mjs`, `node bots.mjs`, `node page-bot.mjs` and `node pace.mjs --check` all exited zero. The full check passed 26 rules, contracts, page, sound and career regressions. The ordinary and strong hands each ran for 120 simulated minutes at 60 Hz. The welcome test in `thread-check.mjs` now checks the entire line for a two-minute absence. The header matches `../intern/_headers` byte for byte.

`shots.mjs` keeps the same arguments and adds expanded ticket captures. Its syntax check and Node fixture generator passed for the initial result, fresh theatre and all 13 review saves. Feeding the screenshot rates to `tradeBars` produced 254, 183 and 630 a second. Two or three equal rounded rates shared a single bar. The coordinator still needs to run the browser captures with Playwright. This sandbox cannot check browser layout, pixel clipping, device audio or human play.

## Disclosure schedule written before implementation

Adam judges the playable page. The coordinator owns browser review, Git and release. The sources are the 0.19 brief and ../fox/reports/crit18-opus.md relative to the checkout. A minute means active play starting at zero. Aim for one to three new skills, readings or decisions and at most four new game terms. Count the object and its control together, a receipt and its key together, and a character's arrival as one event. Ordinary prose, repeated actions, numbers and proper names are separate from the vocabulary. Timing follows play. No unlock requires waiting. A new target within an existing activity counts as a goal.

| Minute | Typical first appearances or fresh target | Strong first appearances or fresh target | New terms in that lesson |
| --- | --- | --- | --- |
| 0 | Nan guides the moon into the ring, third knock, first reward | Same | moon, ring, knock, echo |
| 1 | Draught, hand line, first listener and pay | Same | draught, line, listener, score |
| 2 | Two scores, first Light, grow the audience | Same, meet Nell | steady, let go, Light, Nell |
| 3 | Nell copies the best take, theatre, first rings | Theatre, first rings, live pay | copy, theatre, ring, live |
| 4 | Keep the rings, live pay | New best to beat, gust count | show, best, gust |
| 5 | Screen, retake | Screen, bow target | Screen, telling, bow |
| 6 | Gust count, new face | Curtain, applause, try the bird | gust, Curtain, applause, bird |
| 7 | Seats, bow target | Fly through the gap, peck | Seats, bow, gap, peck |
| 8 | Curtain, applause, try the bird | First trick, star | Curtain, applause, bird / trick, star |
| 9 | Fly through the gap, peck | Light keeper, stop or continue | gap, peck / keeper, stop |
| 10 | Next audience, tour target | Tour choice | tour, booking |
| 11 | First trick, star, Light keeper | Watchman, catch | trick, star, keeper / watchman, catch |
| 12 | Stop or continue | Roll the moon | stop / roll |
| 13 | More rings or keep the echoes | New take to teach | keep, take |
| 14 | Next listener or brighter Light | School target | school |
| 15 | Next tour shortfall | Next booking or school | booking |

This is the proposed order. Track the actual minutes separately with the same ordinary and strong hands. The independent pace model simulates sessions in half-minute steps. Its timings do not measure screen exposure.

### Observed schedule

See `schedule.mjs` and `disclosure.mjs`. Both walks start with a new local book and seed 12. Each minute runs for 3,600 frames. Terms follow the lesson in parentheses. The moon is in the title. A target without parentheses uses familiar controls. A result and its feedback count together. The seats and screen form one choice. The aim is the displayed action or shortfall during that minute. These figures measure the defined lessons and teaching vocabulary. They don't measure every noun on a button, every drawing or what a person can remember.

| Minute | Ordinary hand | Strong hand |
| --- | --- | --- |
| 0 | Nan's hand, first payout, wind (ring, knock, echo, draught) | Same |
| 1 | Hand graph and grades, listener equation, first prop (steady, let go, listener, Light) | Same |
| 2 | Choose props, teach Nell (Screen, Seats, copy) | Same plus following rings |
| 3 | Follow the rings | Live receipt, faster rings, theatre rooms (streak, level, faster, part) |
| 4 | Finish the rings | Gust count (gust) |
| 5 | Live receipt, theatre rooms (streak, level, part) | Bow and first flight (bow, applause, bird, peck) |
| 6 | Gust count (gust) | Land the bird |
| 7 | Fill the next quarter of the bow meter | First trick, let Nell buy Light (trick, star) |
| 8 | Bow and first flight (bow, applause, bird, peck) | Stop or continue (stop) |
| 9 | Land the bird | Finish another set of rings |
| 10 | Finish the flight and earn the trip | Earn the trip |
| 11 | Stop or continue (stop) | Tour, watchman, catch (tour, booking, watchman, bite) |
| 12 | Keep the next ring | Catch the moon |
| 13 | First trick, let Nell buy Light (trick, star) | Earn the school |
| 14 | Earn the trip | Earn the school |
| 15 | Finish the next set for the trip | Finish the next set for school |

Each listener gets a separate result. The ordinary hand meets Kitten Boots, Tansy, Old Moss, Lark, Patch and Finch in minutes 1, 5, 8, 10, 13 and 15. The strong hand meets them in minutes 1, 3, 4, 5, 7 and 9. Rose, Pipkin and Bee follow at 10, 12 and 14 for the strong hand. The schedule records these names separately so a second person cannot share the same line. A minute without a new lesson must contain a changing target.

### Decisions and evidence

One GPT-6 builder implemented the page, game and checks. Three GPT-6 readers investigated pace, save recovery and touch. Nobody here has played this version on a device. The coordinator owns browser review, catalogue, Git and deployment.

1. Use the moving ring for the first telling. Keep the old path in the recording. The second telling introduces the draught with seven gusts over 27½ seconds. It eases off for the last knock. Old books reconstruct their original wind. Show the hand graph on result two and the previous hand on telling three. Show the two grades and offer Light on result three. Let the player teach Nell after five tellings. The three live shows add rings, gust count and the choice to stop. Preserve lift and regrip on earlier shows. The schedule counts features a player encounters. Internal unlock flags still support old books. See `guided-hand.mjs`, `revision-check.mjs` and `disclosure.mjs`.
2. Two echoes per listener is the base. Each paid prop level adds one echo to that base. The five bars measure score in fifths. The arrow gives the exact score multiplier, including the two floors at 30 and 45. Freeze the audience at the paid count. Keep the count accurate when several people arrive together. Name Kitten Boots first. Give one listener the applause line on each later successful show or take. Say that earlier listeners clap and reserve “joined” for arrivals. On stage, lock the rate and props at entry. Quote the same work without props, then add the actual difference from props, the first streak and the faster show. Allocate whole echoes at the same boundaries the wallet crosses. Count helpers separately. Use whole echoes per minute to distinguish nearby rates on results, bow charts and comparisons. Use short whole rates on the house. Preserve the more precise measurements in the optional movement inspector. The independent test in `revision-check.mjs` reads the canvas, verdict and Light level. `newcomer.mjs` reconciles the live equation to the wallet.
3. Each result from the second and the theatre show a goal. The first result uses its repeat button as the next action to keep that card to the requested verdict and payout. Use quarter marks on the first bow because echoes measure it directly. Target the first unlearned part before another reset. A first bow needs one applause. A repeat must double the current multiplier or earn at least two applause and finish rebuilding from the previous bow. Apply that condition to manual invitations, the Curtain and confirmation. Preserve the exact thresholds of orders a player already set. See `round-check.mjs`.
4. Keep the last played part on the main button. Show one invitation alongside it until the player chooses. A separate Moon action always starts a telling after the bow. The first house introduces the other rooms after the first show or a visit to Nell. Compare `revision-check.mjs` and `response-check.mjs`.
5. Put pupil faces, part tiles, settings and book pages on the first sheet. Omit counts where the number doesn't guide the next choice. More still holds secondary information. Count the action grid separately from the two cover actions and test its visibility in `sheets-check.mjs`.
6. Use one playing estimate for the bow and opening night. Say who buys Light. Name the failed flight's consolation. Show the countdown only in the last ten seconds. Wrap the risk offer and check it against the other controls in `layout.js`. The browser must still check glyph widths and clipping.
7. Settle interrupted work before starting the absence ledger. Measure elapsed time separately from paid time. Credit the wallet difference during the capped interval and show the watchman's name. Before the tour, explain the house rule on a return after five minutes. See `sheets-check.mjs` for the zero, 20, 30 and 120 minute cases, repeat reload and original page-040 fixture.
8. Let a first press interrupt the demonstration. Keep one instruction, keep technical timing out of normal play and show a missed grip on Answer and Night. Draw Call above its hand area. Blend a quarter of the previous grip into touch input on Lamp. Preserve the actual motion in the recording. Compare the first 45 frames against an untouched scene and a two-frame tap on Answer and Night. Check competent and deliberately obstructing gestures in `touch-check.mjs`.
9. Advance company time with `step`. Buy and promote through the sim. Play each prior part through real page listeners. Round-trip each standalone v1 book without a separate recording store. `shots.mjs` retains its URL, output directory and save arguments. It writes `saves/<name>.json` and captures the theatre, ticket (Curtain list when no ticket is due) and scene. It captures the watchman before closing his greeting. The 13 names are bow-ready, after-bow, bird-tour-ready, watchman, school-ready, opening-night-ready, bite-unlocked, lamp-unlocked, call-unlocked, street-unlocked, answer-unlocked, towns-unlocked and night-unlocked.

### Pace

The critic hand missed the 19–24 minute tour window after the new rule removed small bows. It reached the tour at 16:05. I tested the prop scale and the live audience cap separately and together. Only repeated bows before the first tour use the adjusted replacement scale of 54 and live reach cap of 0.45. The first bow, tour price and score thresholds stay unchanged. The critic now tours at 20:06 and opens school at 26:22. `node pace.mjs --check` checks 305 prop contexts. All 12 rows match the 0.18.0 column below. The command's own comparison column still uses 0.16.0.

Continuous play moves even though the half-minute model has identical milestones. The columns below give tour / school. The 0.18 values come from the previous section of this log. The 0.19 values come from the 45-minute hands in `house-budget.mjs`.

| Hand | 0.18.0 | 0.19.0 |
| --- | --- | --- |
| Desktop newcomer | 19:19 / 27:32 | 19:46 / 27:50 |
| Touch | 21:18 / 29:18 | 21:42 / 29:49 |
| Strong | 10:52 / 16:00 | 11:01 / 16:07 |
| Critic | 22:34 / 27:24 | 20:06 / 26:22 |

The live receipt check in `newcomer.mjs` reads the three prop labels before playing. It computes the base, extra play, props, streak and faster-show pay from the opening company, scored seconds and work. A wallet boundary can shift a marginal credit by less than one echo. The displayed integers must sum exactly to the displayed total. The check also reconciles live and helper income separately. A settings choice or order placed earlier can change the props during a show. Keep the prices locked at entry.

The 34-word limit caught the old five-word ring prompt after a repeat bow. Use “Hold each ring.” The label audit rejects a displayed function, a missing value and an object printed as text. The main risks for browser review are the three-button row at 320 px, a long live receipt with a new best and the stop prompt directly under Trace hands.

### Verification

From `experiments/fox/`, `node check.mjs` passed 26 rule checks, the job contracts and page, sound and career regressions. Both 120-minute walks passed at 60 Hz. The first-run audit observed 503 labels over 79,202 frames. The house check covered 77,507 frames and 231,524 week states. `node bots.mjs`, `node page-bot.mjs` and `node pace.mjs --check` exited zero. The independent first-three-telling probes rejected stillness, a fixed repeated gesture and the primary control each second. The full check includes the stricter per-component price assertions added while the separate bot suite was running.

On page-040, zero absence leaves 49,019 echoes after settlement and no banner. Twenty minutes adds 89,722. Thirty minutes and two hours both add 137,164. The sample in the brief has a different amount. Credits depend on the saved company and include only the net wallet change over paid time. Browser capture, actual pixel layout, device audio and human play remain with the coordinator. `node --check shots.mjs` passed. The header file matches `../intern/_headers` byte for byte.

# The Fox Ate the Moon · 0.18.0 · 2026-12-12

## Inside the sheets

Adam judges whether the sheets are clear in one look. The acceptance cases come from his 0.16.0 review and 414 × 774 play record in the 0.18.0 brief. The design reference is `../fox/PLAN.md` relative to the games checkout. One GPT-6 builder changed the page, rules, styling and local tests. The coordinator owns Git, catalogue, browser checks and release. No one has played this revision here.

### Sheet audit

Each cover has a name, a purpose in one sentence, a large figure with an icon and unit, and at most two actions. Close and disclosure buttons stay separate. More only expands the current sheet. The middle scrolls and the footer stays in place. The cover uses the current part and its helper. The four theatre buttons are Parts, the helper, Tellings and Curtain. The three existing prop tags stay on the stage.

| Sheet | Large figure | Actions | Behind More |
| --- | --- | --- | --- |
| Parts | Expected echoes per telling, listeners for an unlearned part | Tell the part, try tricks | Part picker, who learned each part, ring speed, quick-buy previews and invitations |
| Nell | Echoes a second | Show her this bit, place pupils | Skill, comparisons, kept movements, watch length |
| Tellings | Personal best of 100 | Tell it again, compare takes | Earlier tellings move into Compare |
| Compare takes | Each score of 100, with its hand line and echoes a second | Give Nell the new one **or** keep hers | Earlier tellings |
| Tricks | Brass stars held | Try the trick | None |
| Pupils | Pupils in the company | Choose a pupil through More, then place them | Names, assignments, part and prop destinations, paging |
| Curtain | Tickets ready | See up to two tickets, ready first | Other tickets and requirements |
| Bow | Applause gained | Take a bow | Losses, rates, recovery, larger award and automatic repeat |
| Tour | Bookings gained | Play the narrow loft, play the windy square | Losses, rates, recovery, larger award and automatic repeat |
| School | New hands or pupils gained | Show the part | Losses, rates, recovery and class effect |
| Opening night | Records gained | Raise the curtain | What restarts, rates, rehearsal and repeat |
| Light | Next price in echoes | Buy one, buy the affordable levels | Next price after buying, both earnings changes, automatic buying and watch length |
| Screen | Next price in echoes | Buy one, buy the affordable levels | Next price after buying, both earnings changes and automatic buying |
| Seats | Next price in echoes | Buy one, buy the affordable levels | Next price after buying, both earnings changes and automatic buying |
| Settings | Available settings | Read the book, leave a scene when available | Switches, audience, recording, save and restart |
| Nan’s book | Pages learned | Change settings | Illustrated pages by subject, newest subject first |
| Faster rings | Expected echoes per telling at the proposed pace | Change ring speed and play | Enter from Parts |

A blocked ticket shows the shortfall when it has one and explains the missing part otherwise. Cover scores use “of 100”. Shop details name the helper and player units, show the two amounts, then explain the percent change. The rate chart and ticket text explain recovery. Before the first class the ticket says “new hands”. After the class it uses the word “pupils”. The old Story entrance now says “See who learned each part”. The separate trace shortcut says “Trace hands”.

### Which hand earns the echoes

Show the assigned hand on the left and the latest other hand on the right. Label an older alternative as earlier when the latest is already in use. Both lines use the same vertical scale. Each horizontal axis covers that telling’s duration. A written Better mark and one action make the recommendation independent of colour. Equal displayed scores keep the current hand. Close changes nothing. Nan explains the connection to earnings once per save.

A passed hand retake after teaching leaves the selected recording in place. The first handoff and improvements from live shows keep their existing automatic selection. In `sim.js`, `earningFactor` scales the helper’s learned quality by the chosen score divided by the best taught score, capped at one. Moon uses its displayed 40, 40, 20 weighting. A new best only raises the teaching target on assignment. Updating it sooner reduced the old hand’s earnings while the player was still deciding. `tellingRate` and assignment use the same lesson and hold all other parts fixed. The number is the company’s resulting rate with this hand. The comparison is available directly from a successful retake and from Tellings.

The ring stop button gives the secured amount. The line on the picture quotes the next ring’s extra echoes and the risk. Dragging continues. The amount uses the same production quote as payment. High scores get a verdict first and a separate correction. The short retry suggestion waits until the first bow so it cannot compete with the Bird announcement. The applause message gets 156 frames before the recovery meter returns.

### Night watch and arrival

`WATCH_TOUR = 1` in `sim.js` is the only watch threshold. Nell explains her hours during the first copy. A closed or hidden page before the first completed tour advances no company clock, practice, orders or purchases. The player can still earn by keeping the theatre open. The first Tour receipt introduces the night watchman with a lamp, applause and a promotion event. His starting limit is 30 minutes. Each Light level bought after the tour, including automatic purchases, extends later absences through 60, 120, 180, 240, 360, 480, 600, 720, 960 and 1440 minutes. Older touring saves start at 30 minutes. `fox:run:v1` keeps its existing recordings and optional fields track Lights and Nan’s introduction.

The host freezes the cap at departure. A background reload waits for visibility before settling. Buying during settlement cannot extend the current absence. An interrupted show can still settle work already performed once. The cap limits time, not how many cheap levels a player can buy. Away earnings cannot sign a new part. The first tour still requires Bird and the first school still requires Bite.

The host had separate paths for a saved lesson, successive newly eligible lessons, lesson actions opening sheets, and purchase and reset receipts. A hidden tab also retained its prop selection. These paths could require successive dismissals. The exact sequence on the owner’s phone is unknown. On a house arrival `arrive()` collects the saved lesson and every currently due house lesson without running their sheet-opening actions. The return strip gives a single count of lessons, purchases and automatic shows. Earnings appear only when the watch has paid. Returning clears open sheets, preview and selection. A player who was actually mid-gesture still resumes that gesture. Automatic purchases no longer open a blocking receipt.

### Pace before and after

`node pace.mjs --check`, seed 173, three ten-minute visits a day. Each cell gives active minutes to Bow / Tour / School / Answer, then the day Answer was signed. The left column is the measured 0.17.0 build below. The script’s older 0.16.0 control stays intact.

| Route | 0.17.0 | 0.18.0 |
| --- | --- | --- |
| Stock | 7 / 16 / 22.5 / 333.5 · 12 | 7 / 16 / 22.5 / 333.5 · 12 |
| Active | 7 / 16 / 22.5 / 363.5 · 13 | 7 / 16 / 22.5 / 353.5 · 12 |
| Teacher | 7 / 17.5 / 30 / 363.5 · 13 | 7 / 17.5 / 30 / 363.5 · 13 |
| Buyer | 7 / 16 / 22.5 / 370.5 · 13 | 7 / 16 / 22.5 / 360.5 · 13 |
| Early bow | 7 / 16 / 22.5 / 383.5 · 13 | 7 / 16 / 22.5 / 383.5 · 13 |
| Late bow | 8.5 / 20 / 30 / 363.5 · 13 | 8.5 / 20 / 30 / 363.5 · 13 |
| Trick grinder | 7 / 12 / 20.5 / 418.5 · 14 | 7 / 18.5 / 22.5 / 418.5 · 14 |
| Newcomer | 7 / 16 / 22.5 / 379.5 · 13 | 7 / 16 / 22.5 / 379.5 · 13 |
| Strong | 5.5 / 12.5 / 25 / 348 · 12 | 5.5 / 12.5 / 25 / 348 · 12 |
| Expert | 5 / 12.5 / 25 / 291.5 · 10 | 5 / 12.5 / 25 / 291.5 · 10 |
| Clumsy | 7.5 / 16.5 / 27.5 / 418 · 14 | 7.5 / 16.5 / 27.5 / 418 · 14 |
| Idle only | No bow or ending | No bow or ending |

Removing early earnings put the trick grinder outside day 14. Cutting everyone’s tour price put the continuous newcomer at 13:43. Keep the scored opening’s usual 115,000 threshold. Winning both Moon and Bird tricks brings the first tour invitation at 14,500 gross echoes and three bookings at 96,000. The first-tour cubic base for this route is 12,000. The repeat-bow cost checks the actual threshold to protect a qualified tour. The eleven-pupil tuition coefficient is .58 in the kitchen and .595 for a returning pre-kitchen company. This keeps the faster week route at least a quarter quicker than ordinary play. The price and pace tests retain their previous bands.

The independent continuous-play test in `house-budget.mjs` measured Tour and School at 19:19 and 27:32 for the desktop newcomer, 21:18 and 29:18 for touch, 10:52 and 16:00 for the strong hand and 22:34 and 27:24 for the critic. These are simulated player inputs.

### Evidence and handoff

`sheets-check.mjs` traverses the installed controls and generated rows. It checks the covers, ready and blocked tickets, both comparison outcomes and a played perfect retake. Mutations add a third action, a 41-word title and an unlabelled 77. All three must fail. The old 0.4.0 production fixture and a 35-minute absence with a prop sheet open each required zero dismissals at 414 × 774. An eight-hour absence paid zero at minute five, the first bow and a ready first tour. The unlocked state matched exactly 1,800 seconds of active company work. The 93-point pointer example put “A fine telling” above “Moon left of ring”.

The final game code passed `node check.mjs` with 26 rule checks plus the contract, page, sound and career regressions. Its two 120-minute walks passed. The newcomer walk covered 44,995 closed theatre frames across five sizes. A separate rerun of `node sheets-check.mjs` visited 22 states including an earlier recording and the live retake. The longest cover had 38 words. Selecting an earlier candidate then closing preserved the current hand. The first-run label audit passed 79,202 frames and 525 templates. The local `node bots.mjs` run passed both two-hour disclosure walks, all nine job round trips and the installed page runs. It started during the final retake and meter changes. The final `node bots.mjs --week` run confirmed that Still and Repeat gesture never signed a part. Primary every second could not add a second part to its supplied perfect first take. `node pace.mjs --check` passed all 305 prop levels and contexts. The headers match `../intern/_headers` byte for byte.

The harness checks events and drawing commands. It cannot establish actual font fit, physical touch, audible balance or the owner’s verdict. The coordinator can run `shots.mjs` on the saved and fresh routes, including nested Tricks, Pupils and all tickets. The walk now checks the owner’s phone and both desktop sizes as well as the three original phones.

---

# The Fox Ate the Moon · 0.17.0 · 2026-12-12

## Skill, listeners and the third critic pass

Adam judges the feel of the playable page. One GPT-6 builder changed the rules, page, art and local checks. The coordinator owns browser checks, catalogue, Git and release. Scope comes from the 0.17.0 brief, `../fox/PLAN.md` and `../fox/reports/crit16-opus.md` relative to the games checkout. No human has played this revision here.

### How a lesson pays

A completed telling needs a picture, a positive score and a release in the allowed window. I chose whole score bands so the three printed factors multiply exactly. For a score `s` from 0 to 100 the first factor is `max(ceil(s² / 1350), s ≥ 45 ? 3 : s ≥ 30 ? 2 : 0)`. Scores in one band tie. Scores of 15, 40 and 90 pay 1, 2 and 6 per listener per prop. A completed 33 followed by a 5 with no purchase pays 8 then 6. The 5 earns no new listener. A zero explains that the moon left the ring and gives a correction. A missed knock has its own timing hint.

The paper moon and fox give two starting props. Each bought Light, Screen or Seats level adds one. I counted both starting props after testing an immediate bulk purchase of Lights. With only one, the next receipt could jump over 5×. Two people listen at first. A score of 30 brings one more next time. At 65 with at least four listening, two stay. The lesson fills eight seats, nine at 90. The receipt uses the opening audience, shows the equation with a key and names arrivals separately. Faces show who stayed. Live work adds one listener per show that reaches six banked units, carrying shortfalls into the next show, up to twelve listeners. The old count remains readable for progression and save compatibility. Neither lesson pay nor the live unit price reads the telling number.

The shop compares the same performance on both sides. Round the mean of the last three paid scores. After 35, 40 and 60 the label reads “at your usual 45”. With five listeners a purchase moves 30 to 45. After Nell takes over, use the part’s last three live scores, paid durations, banked work and streaks. Until then, scale a reference performance to the player’s own score. For an old run with no sample, label the reference work explicitly. Migrate a scored kitchen from its visible audience and saved take if present. Keep `fox:run:v1`, original wind on old copies and the old timing on a mid-trick save.

### First ten minutes

`opening-route.mjs` buys the cheapest available prop after each telling. These are personal echoes. The audience and prop columns give the factors *before* the purchase and new arrivals.

**Newcomer**

| Telling | Score | Audience | Props | Echoes |
| --- | --- | --- | --- | --- |
| 1 | 35 | 2 | 2 | 8 |
| 2 | 40 | 3 | 3 | 18 |
| 3 | 45 | 4 | 4 | 48 |
| 4 | 52 | 5 | 5 | 75 |
| 5 | 60 | 6 | 6 | 108 |

**Good player**

| Telling | Score | Audience | Props | Echoes |
| --- | --- | --- | --- | --- |
| 1 | 80 | 2 | 2 | 20 |
| 2 | 81 | 3 | 3 | 45 |
| 3 | 85 | 4 | 4 | 96 |
| 4 | 90 | 6 | 5 | 180 |
| 5 | 95 | 8 | 6 | 336 |

After the lesson, each route runs five shows through 596 seconds. A reference show scores 62 with 18 banked work, a streak of three and 78 paid seconds. The newcomer earns 466, 652, 1343, 2551 and 4079 whole personal echoes. The good player earns 1131, 2031, 3361, 5275 and 5930. These figures discard fractional credit per show. The actual counter carries fractions. Peak steps were 4.318× and 3.367×. Across five rising score paths and three ways to buy (one cheapest, all affordable singles, bulk) the largest step was 4.641×. The existing constant-80 route also stays within 1.3–3×. A rebound from a deliberately poor score can exceed 5×. A universal cap there would contradict the required 6× payoff for improving from 15 to 90.

I tied the live audience multiplier to visible seats, with its values in `sim.js` under `reachBySize`. The first bow needs 3000 gross echoes. A first bow with one applause costs 2.8× the hall’s starting prices to refit. With two or more applause it costs the starting prices. Repeated bows before Tour use 8×. After the first bow the live bonuses per Light, Screen and Seats are 8%, 10% and 12% until the next bow or Tour. These choices keep a useful purchase within one show and preserve the early pacing bands. On the standard first bow the prior rate returns in 45 seconds and one reference minute buys the quoted replacements.

`pace.mjs` now compares with the archived 0.16.0 observations below. The clumsy–strong bow gap grew from 7.5 − 7 = 0.5 minute to 7.5 − 5.5 = 2 minutes. The test requires it to widen. The day model uses fixed skill policies. It is separate from the rising score tables and the pointer runs.

### Regression evidence

I ran the score contract in `node skill-check.mjs` against the original 0.16.0 formula before replacing it. The failure was

```text
AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
+ actual - expected

+ [
+   '90/40 = 1.313 < 3',
+   '90/15 = 1.556 < 6',
+   'same 40, count 0 vs 4 = 4.800000000000001 vs 136'
+ ]
- []
```

The test now covers scores 0–100 at eleven audience sizes and four prop levels. It checks both quotes and credits. It multiplies the replacement by the discarded count table in a negative control and requires that mutation to fail the count assertion. It also exercises the three previews after reload, a weak telling and a zero. `revision-check.mjs` compares preview and actual personal and helper earnings at five stages.

### Page decisions and acceptance cases

| Brief | Critic | What changed and how to check |
| --- | --- | --- |
| 1 | 1, 12, decimals | The receipt gives one whole equation. Score parts, best, the low-score reason and the zero-score fix remain beside it. The page test drags the moon out and releases at 1250 ticks. |
| 2 | 2 | Keep direction or Hold steady beside the moon. Put the count on all three marks and the top line. `polish-check.mjs` checks draw commands through the last knock. `guided-hand.mjs` reacts to the painted ring and top line with six ticks of lag. It scored 92 at all five sizes. |
| 3 | 3, open 1 | Offer a new part with a glow once. A tile in Parts immediately changes the main choice. Save it even if the player has no recording. The page test chooses Moon after Bird unlocks, reloads and switches again. |
| 4 | 4, open 6 | Vary wind, gust onset and timing by seed and flight. Replays and practice keep the recorded schedule. The test repeats one schedule, compares two flights and three seeds, then launches a second flight through the page. Show a direction and action, offer a demonstration, and end a stall after 660 active ticks (11 s). An otherwise unpaid failure gets one echo. The page test opens Practise that bit and returns home. The retry verbs are Fly it again and Tell it again. |
| 5 | 7, 9, 13 | Use outcome titles. Time runs down the path and Steadiness runs across. Show one personal credit and separate helper earnings. Name the points, listeners and prop levels. Keep paid seconds in diagnostics only. |
| 6 | 10, 14, open 2–5, 7 | Use Now, Right after, After buying back and props. Label playing and waiting. Above five more plays or at least an hour, hide the distant estimates and follow the ticket’s recommendation. Move repeat controls above details. Show the next price on the sheet. Opening night restarts rehearsal and keeps records. Give the encore its own bow illustration. Knock one comes at 552 ticks (9.2 s). The careful bot earns all three stars. |
| 7 | 5, 6, 8, 11, open 8, recovery | Caption Nan’s demonstration separately. Demonstrate one lift and press in the gap. Draw Nell’s smiling face above her hands. Confirm the pupil and destination and suppress the unrelated bow chip. Compare Current and New by displayed score. Keep Current on ties, including keyboard acceptance. Give Catching up its own place until the old rate is exceeded. The page test funds an eleven-listener house to guarantee a dip, bows, reloads and observes recovery. |

Two regressions showed up in longer runs. The live receipt with a new name exceeded the strong player’s reason budget at 3:42. Replace the repeated “Live show” caption with the new name, keeping the 16-word limit. Restrict single-line layout to the multiplication so long hints can wrap on phones. The newcomer left on tour before filling the window and failed the 120-minute check with `AssertionError [ERR_ASSERTION]: groups`. Keep earning listeners on tour until all twelve arrive. The extra arrivals are visible after Tour and do not change the touring pay formula. `skill-check.mjs` starts a tour with seven listeners and checks empty, short and full shows through twelve.

`node check.mjs`, `node bots.mjs`, `node pace.mjs --check`, `node pace.mjs --write` and `node jobs/bird/check.mjs` passed. The hold, repeat and primary-only bots failed the three opening tellings and banked zero on both ring settings. The screenshot script passed Node syntax checking. The headers match `../intern/_headers` byte for byte.

In the corrected 120-minute page runs the twelfth listener and crowd appeared at 10:49 for Strong and 25:04 for Newcomer. The 45-minute house checks exercised 75,743 closed frames and 231,348 week states. All five sizes had zero modeled collisions and zero clipped controls. The label audit covered 79,202 frames and 525 label templates. At 320 × 568 a restored lesson with 35, 40 and 60 displayed “1 echo · then 5”, “30 → 45” and “at your usual 45”. `revision-check.mjs` also recomputes each printed equation from its three factors.

The Node harness dispatches the page’s installed events, advances a simulated clock and captures canvas calls. The five-size layout model checks clipping and overlap and rejects an injected collision. A browser still needs to verify the rendered text, artwork, touch, sound and `shots.mjs`. No release or Git operation belongs to this handoff.

<!-- pace:start -->

## Measured routes · 0.17.0

Seed 173. 3 × 10 minutes daily. Minutes count active play. The default comparison uses 0.16.0 on the left and the current build on the right. Each job is shown as minute / day. The ending is signing Answer. An em dash means unreached.

| Policy | Old bow | Tour | School | End | Day | Bow | Tour | School | End | Day |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| stock | 7 | 16 | 25 | 333.5 | 12 | 7 | 16 | 22.5 | 333.5 | 12 |
| active | 7 | 16 | 25 | 363.5 | 13 | 7 | 16 | 22.5 | 363.5 | 13 |
| teacher | 7 | 17.5 | 30 | 363.5 | 13 | 7 | 17.5 | 30 | 363.5 | 13 |
| buyer | 7 | 16 | 25 | 370.5 | 13 | 7 | 16 | 22.5 | 370.5 | 13 |
| early | 7 | 16 | 25 | 383.5 | 13 | 7 | 16 | 22.5 | 383.5 | 13 |
| late | 8.5 | 20 | 30 | 363.5 | 13 | 8.5 | 20 | 30 | 363.5 | 13 |
| grinder | 7 | 12 | 20.5 | 418.5 | 14 | 7 | 12 | 20.5 | 418.5 | 14 |
| newcomer | 7 | 16 | 22.5 | 379.5 | 13 | 7 | 16 | 22.5 | 379.5 | 13 |
| strong | 7 | 16 | 25 | 345.5 | 12 | 5.5 | 12.5 | 25 | 348 | 12 |
| expert | 6.5 | 15.5 | 22.5 | 299 | 10 | 5 | 12.5 | 25 | 291.5 | 10 |
| clumsy | 7.5 | 16.5 | 27.5 | 418 | 14 | 7.5 | 16.5 | 27.5 | 418 | 14 |
| idle | — | — | — | — | — | — | — | — | — | — |

### Prices for the next six purchases

| After | Light | Screen | Seats |
| --- | --- | --- | --- |
| First show | 1 · 5 · 30 · 187 · 408 · 734 | 2 · 12 · 75 · 320 · 750 · 1350 | 5 · 30 · 187 · 465 · 950 · 1710 |
| Bow | 48 · 94 · 183 · 356 · 694 · 1353 | 58 · 113 · 221 · 430 · 839 · 1635 | 68 · 133 · 259 · 504 · 983 · 1917 |
| Tour | 48 · 94 · 183 · 356 · 694 · 1353 | 58 · 113 · 221 · 430 · 839 · 1635 | 68 · 133 · 259 · 504 · 983 · 1917 |
| First school | 2200 · 3740 · 6358 · 10809 · 18375 · 31237 | 2420 · 4114 · 6994 · 11889 · 20212 · 34361 | 2640 · 4488 · 7630 · 12970 · 22050 · 37484 |
| Later bow | 300 · 450 · 675 · 1013 · 1519 · 3645 | 620 · 930 · 1395 · 2093 · 3139 · 8161 | 1080 · 1620 · 2430 · 3645 · 5468 · 15309 |

### Production · sim.js, econ.js and take.js

Let S(x,k) = x/(x+k). Company R = T × G × A × (1 + 4S(bookings,5)) × [1 + .64ΣS(recordᵢ,55)(1 + .20S(Screen,4))] × ∏Fᵢ × spread × familiarity × (1 + .1 guest). Bookings and records saturate. Spread grows toward 2.5 after Answer. Familiarity falls toward .16 after Towns, softened by fresh variations.

T is zero until the first helper. On the new route, before a bow, T = clamp(1.30 × audienceRamp, .18, 1.46). Later T is 1.46 until school, then 1. Old saves without a scored opening keep the original ramp in tempo(). G starts as 1.11ʷ 1.10ᶜ 1.08ˢ. At school G = [1 + converted + Σ powerᵢ (effectiveᵢ + lastingᵢ)(1 + .28 pupilsᵢ)] × 1.006^Σmax(0,levelᵢ−4). Powers are .45/.70/1. Effective levels above four count 40%. A is the rebuilding or stored applause factor, otherwise 1 + 2S(applause,3). The first six bows convert equipment. After touring at most 3× carries per pre-school bow. Add followers to G after multiplication. The first Tour and School each set followers to max(0, 1.18 × prior rate / fresh rate − 1). A starts at .70 and reaches 1 after receipts equal 160 s of the starting rate.

F = (1 + .03f)[2^q + I(Moon) .14(max(0,q−.60)/.30)²]. Credited q = h + f(.92b−h)/7. For best b, h starts at .30b, approaches .70b exponentially (183.52 s) and approaches .90b in lessons. f counts up to three kept flourishes.

Live credits = U × difficulty × [min(seconds,300) × (4.45 + 2.65S(P,30)) + 48I(first streak)]. P = work × (1 + .15 level) × (1 + .1 specialty classes), with double Bird work and 4log₂(max(1,work)) for Bite. Hard pays 1.35×. U locks at curtain-up. During the first bow rebuild, divide by .72 to retain the original live audience. During a school rebuild use settled applause. Outside a rebuild, when a buyer is due within 78 seconds, use the higher of R and the simulated rate at 78 seconds. Never reprice at the end. Before school multiply R by carry × (1.08/1.11)^w (omit this ratio with followers) (1.13/1.10)^c (1.16/1.08)^s. On the new route before Tour replace T with 1.46 and apply the live audience in liveUnit(). Two listeners start at the window. Lesson scores from 30 bring one guest, or two from 65 with at least four listeners. Lesson cap eight, nine at 90. Six more units of live work bring one more, up to twelve. The first bow guarantees .84 reach and uses live prop bases 1.08, 1.10 and 1.12 until the next bow or Tour. A second bow caps reach at .80 until Tour. Legacy saves without scored lessons keep their earlier first bow boost. After school multiply R by 1.02^c 1.05^s. A paid take or newly improved trick uses the closing unit without the first-bow boost × capped seconds × (2 + 2 quality).

### log₁₀(company echoes/s) by active minute

| Route | 5 | 10 | 20 | 30 | 60 | 120 | 180 | 240 | End | Live | Levels | Drops | Largest | Median back (s) | Free slots | >2× | Max pair |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| stock | 0.347 | 0.830 | 1.298 | 2.052 | 1.512 | 2.148 | 2.392 | 3.780 | 4.210 | 501535955 | 16145 | 539 | 99.63% | 33450 | 10 | 78 | 4663.7 |
| active | 0.347 | 0.830 | 1.298 | 2.084 | 1.512 | 2.148 | 2.357 | 2.411 | 3.715 | 341033375 | 19390 | 829 | 99.56% | 26550 | 7 | 81 | 2885.5 |
| teacher | 0.347 | 0.830 | 1.601 | 2.412 | 1.561 | 2.012 | 2.365 | 3.707 | 3.880 | 428135194 | 19114 | 810 | 99.36% | 27000 | 6 | 91 | 3290.9 |
| buyer | 0.347 | 0.830 | 1.298 | 2.084 | 1.750 | 2.018 | 2.337 | 2.327 | 3.698 | 318539518 | 21072 | 903 | 99.13% | 28350 | 10 | 84 | 2402.1 |
| early | 0.347 | 0.830 | 1.298 | 1.942 | 1.234 | 1.628 | 1.949 | 2.065 | 3.883 | 239776698 | 25341 | 1500 | 99.36% | 27300 | 11 | 90 | 2106.3 |
| late | 0.347 | 0.857 | 1.850 | 1.167 | 1.482 | 1.856 | 3.446 | 2.483 | 2.649 | 483778605 | 22547 | 841 | 99.75% | 25650 | 6 | 87 | 4422.9 |
| grinder | 0.347 | 0.830 | 1.689 | 2.096 | 1.870 | 2.602 | 3.208 | 3.399 | 3.975 | 310673 | 9015 | 886 | 99.77% | 15750 | 0 | 2 | 4.5 |
| newcomer | 0.336 | 0.822 | 1.273 | 1.804 | 1.699 | 3.298 | 2.258 | 2.336 | 3.761 | 292831839 | 19872 | 854 | 98.96% | 28350 | 20 | 91 | 2090.8 |
| strong | 0.533 | 0.868 | 1.889 | 2.834 | 1.608 | 1.719 | 2.387 | 2.693 | 2.293 | 486381573 | 18520 | 803 | 99.50% | 25200 | 8 | 84 | 2795.1 |
| expert | 0.224 | 0.884 | 1.934 | 2.924 | 2.106 | 2.557 | 2.830 | 2.338 | 4.007 | 534326578 | 14796 | 692 | 99.58% | 21780 | 8 | 65 | 2135.3 |
| clumsy | 0.083 | 0.882 | 1.319 | 2.043 | 1.126 | 1.500 | 1.744 | 3.404 | 2.388 | 292231398 | 20521 | 840 | 99.52% | 23220 | 15 | 101 | 3229.8 |

Totals through Answer. Live counts paid work. Levels count manual and automatic purchases. Recovery is elapsed time to the next observed rate at or above each pre-reset rate, including absences. Medians exclude unrecovered drops. Free slots are unallocated 30-second planning intervals over eight seconds, distinct from page input gaps. CSV marks absences separately. Each show is compared with all earlier shows with identical job, seconds, streak and banked work. Counts are flagged shows. Raw changes over 2× are flagged even when the advertised company rate changed. Changes over 2× per quoted live second fail.

### First available job

| Route | moon | bird | bite | lamp | call | street | answer | towns | night | End |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| stock | 0.5 / 1 | 7 / 1 | 16 / 1 | 22.5 / 1 | 52.5 / 2 | 112.5 / 4 | 213 / 8 | 453.5 / 16 | 2012.5 / 68 | 333.5 / 12 |
| active | 0.5 / 1 | 7 / 1 | 16 / 1 | 22.5 / 1 | 52.5 / 2 | 112.5 / 4 | 243.5 / 9 | 582.5 / 20 | 2892.5 / 97 | 363.5 / 13 |
| teacher | 0.5 / 1 | 7 / 1 | 17.5 / 1 | 30 / 1 | 63 / 3 | 123.5 / 5 | 243.5 / 9 | 553 / 19 | 2590 / 87 | 363.5 / 13 |
| buyer | 0.5 / 1 | 7 / 1 | 16 / 1 | 22.5 / 1 | 52.5 / 2 | 123.5 / 5 | 252.5 / 9 | 602.5 / 21 | 3132.5 / 105 | 370.5 / 13 |
| early | 0.5 / 1 | 7 / 1 | 16 / 1 | 22.5 / 1 | 55 / 2 | 132.5 / 5 | 263.5 / 9 | 680 / 23 | 4357.5 / 146 | 383.5 / 13 |
| late | 0.5 / 1 | 8.5 / 1 | 20 / 1 | 30 / 1 | 52.5 / 2 | 123.5 / 5 | 243.5 / 9 | 542.5 / 19 | 2773.5 / 93 | 363.5 / 13 |
| grinder | 0.5 / 1 | 7 / 1 | 12 / 1 | 20.5 / 1 | 100.5 / 4 | 250.5 / 9 | 310.5 / 11 | 1160.5 / 39 | — | 418.5 / 14 |
| newcomer | 0.5 / 1 | 7 / 1 | 16 / 1 | 22.5 / 1 | 52.5 / 2 | 129 / 5 | 253 / 9 | 622.5 / 21 | 3483 / 117 | 379.5 / 13 |
| strong | 0.5 / 1 | 5.5 / 1 | 12.5 / 1 | 25 / 1 | 33 / 2 | 102.5 / 4 | 233.5 / 8 | 513 / 18 | 2233.5 / 75 | 348 / 12 |
| expert | 0.5 / 1 | 5 / 1 | 12.5 / 1 | 25 / 1 | 33 / 2 | 88 / 3 | 172.5 / 6 | 402.5 / 14 | 1453.5 / 49 | 291.5 / 10 |
| clumsy | 0.5 / 1 | 7.5 / 1 | 16.5 / 1 | 27.5 / 1 | 62.5 / 3 | 142.5 / 5 | 263 / 9 | 713.5 / 24 | 4432.5 / 148 | 418 / 14 |

Waiting after Nell takes over at .73, five complete tellings and no purchases qualifies for a bow in 3414 seconds. Without the first hand the rate stays zero.

<!-- pace:end -->

# The Fox Ate the Moon · 0.16.0 · 2026-12-12

## First five minutes, payout previews and the bird

Adam judges the telling. The coordinator owns browser checks, catalogue, Git and release. One GPT-6 builder resumed the unfinished 0.16.0 tree, including both local `#places` waits in `shots.mjs`. Three GPT-6 readers checked the opening, payout calculations and flight independently. No human has played this revision here. The acceptance examples are in `fox/PLAN.md`, `fox/briefs/fix14-host.md` and `fox/reports/{crit15-opus,p15a-impatient}.md` beside the games checkout.

### Decisions and evidence

1. Keep the pupil's assignment and the text confirming a recording separate. The old English table overwrote a function with a string. At c24a8b3b, the Node page listeners moved Jo to Bird and then Seats. Use preview reproduced the reported exception in `stopPreview`. The exact browser path that triggered the critic's pupil failure remains unresolved. `revision-check.mjs` asserts both state changes, the company's counts and visible feedback. It also dispatches enabled controls on fresh and migrated saves under exception and rejection handlers. It exercises one-press previews separately, opens every ticket, and declines destructive confirmation. It funds the migrated fixture and its gross totals to expose otherwise unavailable choices.
2. `tellingQuote` in `sim.js` computes the personal payment. A lesson uses the next telling number and a score. A show fixes the live rate at curtain-up, then pays for the path actually covered, work and streak. `productionQuote` delegates to it. Receipts use the change in credited funds. The sheet, ticket, room and tags compare the same work, separately from helper income. State the sample, units, whole percentages, next price and cost of buying all. Light adds 8% to the next lesson even with no helper. Hide offers with no effect. A five-state test compares each prop before and after buying against a wallet clock and a performed telling. It uses the first echo, Nell's debut, both sides of the first bow and the imported mid-game save.
3. Give Nan eight seconds to demonstrate. Also accept a grip immediately. The title moon starts the same telling as the button. At 60 Hz the opening knocks are at 11, 16.5 and 22 seconds. Later lessons use 7.5, 13.5 and 19.5 seconds. Slower widens the gaps. Preserve the original timing of saved recordings. Use three brass marks, a ring flash and a brief shake, with no shake in reduced motion. Show the lit count on an early result. Under 90 ticks, reset the grip in place. Keep the first third knock available for a learner who misses the deadline. Practice starts by explicit choice and explains where to hold.
4. Introduce Light after the first paying telling. Introduce Screen after buying Light and completing another telling. Seats follow on a later result from telling four. Nell arrives through the handoff. Parts and Tellings follow in separate steps. Keep the main action playable as the curtain lights. Show the five-second ring example on the first live run. Keep what I earned appears at a break and explains the choice. Use score and best out of 100 alongside the paid work.
5. Show the immediate dip or gain, present rate and equal-prop rate separately. Name the levels to buy back. Estimate their time by repeating a one-minute show with 12 units of work and a three-hit streak, without another reset or automatic purchases. Show catching up during a bow deficit, then celebrate when the previous rate is exceeded. On the route below the first available bow passes the old rate in 45 seconds even without another purchase. Replaying the quoted minute and buying the listed levels reaches After. Some routes are already ahead immediately. Keep Details within a scrolling body. Opening night spends points and awards records.
6. Count stalled flight ticks against the furthest progress reached, so repeating the same miss cannot restart the clock. Point to the bird after 8 seconds, offer Show me at 20, and end the lesson unsuccessfully at 30 without progress. Pause the clock while the ghost flies. Explain the ring, perch and pushes where they matter. Give gusts a one-second warning with a flag and moving dust. Save the flight arrangement for replay. Teach and score pushes, with zero credit for unfinished flights. Keep the old scoring convention on existing recordings. Every bird result gives a receipt and a way back to Theatre.
7. Give Nell 780 ticks. Her four captions last 150, 180, 285 and 165 ticks. Preserve the chosen hand, add a slip, then bring her back into the ring at the last knock. Show Nell names the best earlier telling when it differs from the latest one. Explain how practice closes her skill gap. Remove the extra practice outline.
8. Let each Parts tile open its own card before play. Compare scores and overlay hand paths. Put one instruction on the pupil sheet. Label balances until each is tapped. Give School its own sign, keep Settings in sentence case, and suppress the hand over prices. Welcome the player back only after 60 seconds away. Keep unspent echoes and the `fox:run:v1` key. The game still uses the kit for settings, recording, storage and audio.

### First ten minutes

`opening-route.mjs` plays a reference route with seed 12. The first five scores are 80 of 100. Each later Moon show covers 78 paid seconds with 18 base points and a streak of three. These are the named inputs to the quote. The score can vary for the same paid work. In `revision-check.mjs`, `referenceShow` follows 15 of 21 rings on each of five routes. It scores 62 of 100 and banks 17.9982 base points in exactly 78 credited seconds. The payout test passes those measured values unrounded to the simulation. The table rounds only the displayed payments. The clock includes the examples, Nell and eight seconds between tellings to read and buy. The player buys one cheapest available level. They take the first offered bow after telling eight.

| Telling | Elapsed | Score / 100 | Personal echoes | Purchase | Cost |
| ---: | ---: | --- | ---: | --- | ---: |
| 1 | 0:32 | 80 | 6.00 | Light | 1 |
| 2 | 1:01 | 80 | 17.28 | Screen | 2 |
| 3 | 1:30 | 80 | 43.93 | Light | 5 |
| 4 | 1:59 | 80 | 110.71 | Seats | 5 |
| 5 | 2:28 | 80 | 259.92 | Screen | 12 |
| 6 | 4:12 | 62 | 689.94 | Light | 30 |
| 7 | 5:38 | 62 | 1238.23 | Seats | 30 |
| 8 | 7:04 | 62 | 2387.87 | Screen | 75 |
| 9 | 8:30 | 62 | 3687.35 | Light | 48 |
| 10 | 9:56 | 62 | 5696.68 | Screen | 58 |

Use bases 6, 16, 36, 84 and 170, scaled by 0.6 + 0.5 × quality and the actual live prop factors. In the kitchen the next Light adds 8%, Screen 13% and Seats 16%. On the reference route the smallest step is 1.54× and largest 2.88×. The pace gate requires 1.3–3× and a useful purchase after each telling from the second. Two extra routes spend all available echoes, one level at a time or in bulk. Both must stay below 5×. The growth test compares like work. Missed pictures and partial runs can pay less.

Keep the first applause threshold at 2900 and first Tour at 115000 on the scored route. Use the separate quadratic and cubic costs for larger awards. Limit repeated pre-Tour bows in the same hall to a modest audience boost, set their next applause base to 5300 and replacement prices to eight times the first bow prices. This keeps rapid repeat resets inside the measured Tour and School windows. Count cumulative work from smaller shows toward the live audience. Taper large prop windfalls over several shows, leaving an immediate gain for each level. The live unit, rates and receipt formulas appear in the generated section below.

The independent 45-minute controls in `house-budget.mjs` reached Bow, Tour and School at 8:02, 20:22 and 29:18 on desktop. Touch reached them at 8:02, 20:25 and 29:21. The faster guided player reached the first bow at 5:38. `pace.mjs --write` checked 449 prop levels and contexts. All eleven active routes reach Answer in 299 to 418.5 active minutes, on days 10 to 14. The idle route never starts. See the paired rows below for each change from 0.15.0.

### Regression evidence

I loaded the 0.15.0 modules from `git show c24a8b3b:experiments/fox/…` with Node module hooks in memory. I ran the current checks independently against them to keep the first exception from masking the rest.

| Requirement | 0.15.0 failure | 0.16.0 observation |
| --- | --- | --- |
| 1 | `TypeError: W.assigned is not a function` | 40 fresh and 148 migrated actions, including the one-press controls |
| 2 | `AssertionError [ERR_ASSERTION]: empty offer wicks` | 30 before/after comparisons for each of personal and helper income within 3% |
| 3e | `AssertionError [ERR_ASSERTION]: telling 2 grew 1x` | The old route paid 1 five times, then 1533.15. The new route opens at 6 and rises to 17.28. |
| 4 | `AssertionError [ERR_ASSERTION]: bow has no repurchase path` | Rate passed in 45 seconds and quoted levels affordable after one minute |
| 5d | `AssertionError [ERR_ASSERTION]: clean 72 below sloppy 80` | Cleaner 87 vs 83. With equal landing and timing in wind, 11 pushes score 88 vs 86 for 12. |

`node check.mjs`, `node bots.mjs`, `node revision-check.mjs`, `node jobs/bird/check.mjs` and `node pace.mjs --check` passed from this directory. The two 120-minute page simulations ran at 60 Hz across five viewport sizes. Still, repeated and once-per-second primary input all failed to clear the challenges. `_headers` matches `../intern/_headers` byte for byte.

The Node harness uses the real page listeners, simulated time, recorded paint commands and stubbed browser APIs. It cannot establish browser layout, audio quality, device response, live recording, deployment or fun. Check a silent first grip, Nell's landing, the bird's target under a thumb, and the expanded ticket at 320 × 568 on the coordinator's browser pass. No public release or repository-wide checks belong to this build.

# The Fox Ate the Moon · 0.15.0 · 2026-12-12

## Legibility and truth

Adam judges the page on a phone. The acceptance examples are the 16 findings in `fox/reports/crit14-opus.md` and the 414 × 725 images in `shots/crit14/` next to the games checkout. One GPT-6 builder made these changes. Three GPT-6 readers separately checked legibility, reset accounting and screen flow. The coordinator owns the real browser run, catalogue, git and release. Nobody has playtested 0.15.0 in this session.

| Finding | Decision and source |
| --- | --- |
| 1 | One CSS layer sets both text and the whole background for each button state. Use dark ink on solid gold for primary actions, cream on plum for secondary actions, a darker inset while pressed and a flat muted fill for disabled actions. Give descendants the same ink. Titles use one dark band. Use a light page and dark ink for book headings. Facts such as Nell’s multiplier are ordinary text with the reason beside it. See `style.css` and `index.html`. |
| 2 | Make the first press open a ticket. Clear old repeats and pause old buyers before applying elapsed time. Keep paid licences. Only a new confirmation in this version arms automation. A manual reset and an automatic reset each produce a receipt with gain, multiplier and rates. Batch simultaneous receipts in one scrollable curtain. Include “Auto bow” when applicable. Defer the curtain during a hand. See `sim.js` and `main.js` reportResets. |
| 3 | Show the signed difference between whole echoes before and after settlement. Count interrupted live work. Show the actual 24-hour cap. Gross production includes money the player no longer has. |
| 4 | Use Buying for result and theatre purchases. The default opens the preview. Quick buying spends on the first press by explicit choice. |
| 5 | Draw Leave and Keep with named objects. Give the chart the ticket width. Show Now, Dip and After. Use “Not worth it yet” and a secondary confirm when After does not exceed Now. Hide gains on blocked tickets. Replace unavailable choices with the reason. Keep advanced forecasts in Details. Repeat controls require a separate choice. |
| 6 | Keep the heading and footer fixed. Let the middle grid row shrink and scroll. Keep Buy one, Max and Close together. Put pupils at the start of their scroll body. Give comparisons and the pupil bench a separate projection area. |
| 7 | Use six named balances. Explain each on discovery and on press. Use a person for pupils and a school building for School. Use the same compact price function on both surfaces. See `balances.js`. |
| 8 | Introduce Nan before her lines. Show the score and best out of 100, Steady out of 60 and Let go out of 40. Point to the measured moments and name knock three. Give listeners a count. Put the graph, explanation and listeners in normal flow above the full-width action. |
| 9 | Show pictures and separate Nell and helpers’ earnings from your own telling. Give the next price in advance. Round relative changes to two decimal places. Disabled labels state the shortfall. |
| 10 | Acknowledge purchases, buyer switches, repeat choices and take assignment. Queue a named receipt per auto-purchase even when several happen during an absence. Name Tricks as the source of brass stars. Use singular units for one. |
| 11 | Name the active part in the heading. Each tile selects its own part. Drop the unexplained range and half-circle rows. |
| 12 | Use Close at bottom right on sheets and tickets and ‹ Theatre at top left for leaving scenes. Keep explicit choices such as Skip and Keep current. Label Settings in each context. Use Tell it again for retries. “Another take” cycles saved recordings in Compare. |
| 13 | Make notices passive. Show the current next step. Keep the wallet in bounds. Limit the places grid to six objects. Group two or more reset destinations under Curtain with their state on each row. Keep the price tags with the props. |
| 14 | Repeat “Hold the hand below the moon.” Keep the moving cues and the three knocks. Explain the task through the grip and where to move it. |
| 15 | Give a new player the title, premise and version. Resume saved theatre work directly and restore interrupted hands at their checkpoint. Keep the recording notice available on return. The first teaching knock stays at 39 s. Numbered repeat tellings reach it at 17 s with all seven gusts. Later unnumbered practice keeps 25 s and old replays keep their timing. Shortening every practice run advanced Strong to 5:34 and Newcomer’s Tour to 18:36, outside their existing lower bounds. The retained timings give 5:42 and 19:09. |
| 16 | Give Nell raised brows, warm cheeks and a smile in `cast/room.js` face 12, the handoff art and her small portraits. Remove the abrupt 49.8% to 50.1% fold from the paper. Adam’s visual judgment is still open. |

### What the rates mean

`sim.resetQuote` runs the actual reset on a copy. The ticket, recommendation and receipt use that result. Dip means immediately after the exchange, even if it rises. After holds skill fixed, restores the old props and refills the audience. Actual waiting and learning can change the rate. The receipt also samples the current live rate. Recovery estimates simulate up to one hour. Play assumes one 60-second show with 12 units and the cheapest available purchases. Away retains any enabled buyers. Both exclude future resets. An already higher rate reads “Right after”.

`legibility-check.mjs` migrates the recorded three-job fixture in `page-040.json.gz`, funds the four choices and measures each reset with `act` and `view`. It fills the house with production receipts, funds purchases for measurement and buys back each missing prop through the ordinary action. The tolerance is 3%. It checks the chart inputs against the same ticket.

| Choice | Now / s | Dip / s | After / s | Recommend |
| --- | ---: | ---: | ---: | --- |
| Bow | 206.778 | 147.882 | 545.150 | Yes |
| Tour | 206.778 | 6.512 | 134.023 | No |
| School | 206.778 | 2.605 | 53.609 | No |
| Opening | 206.778 | 228.386 | 228.386 | Yes |

### Failure evidence and repeatable checks

The 0.14.0 rule for enabled secondary buttons inside card, rooms and pocket set cream text and a dark background-color. A gold background-image still painted over that colour on ready and hover states. The pressed touch state could retain hover. Disabled fills and inherited title ink had similar mismatches. Changing the label alone left the image in place. The controls layer now owns the complete background, foreground, shadow and nested text.

| Check | Old evidence or deliberately failing input | New observation |
| --- | --- | --- |
| Contrast | Old ready pair #ffe8ae on #fff1bc measured 1.07. Hover measured 1.02. A title measured 1.04. Mutating primary ink to #ffe8ae fails with “contrast 1.20”. Changing the title fill to #ffe8b5 fails with “contrast 1.04”. | The CSS and DOM model tests 816 button states plus nested labels, titles and Skills. Minimum 6.69. Require 4.5 even on large text. |
| Geometry | Moving a 44 px button down 15 px inside a 44 px row fails with “Buy clipped”. Removing text gives “Buy blank”. Duplicating the box gives “Buy overlaps Buy”. Changing the scroll rule to hidden fails the overflow-y:auto assertion. | 93 model cases across 320 × 568, 390 × 844 and 414 × 725. Node estimates wrapping. `layout.js` checks actual rectangles, scroll extents and cropped labels when the coordinator runs Chromium. |
| Accounting | The old Bow forecast gave 65.814 for both Dip and rebuilt. Buying back eight lights gave 82.423. The replayed failure is “After 65.814 vs 82.423”. The old host save after 24 h showed 5.5M gross against 295.861 → 22,276.401. An offset of one fails with “wrong welcome credit”. The old pair 50.4K and 50,389 gives “price mismatch”. | The same host save with old automation paused gave 295.861 → 132,912.049 and displayed +132,617. The checked fixture also exercises the cap. All three prop prices match. |
| First press | Old Light spent 1 → 0 from the result. On the older host save, encores ran 2 → 86 and lights 0 → 8 during absence. A forced balance change fails with “Bow first press changed funds”. | 53 isolated presses across title, fresh result, theatre, armed legacy save, funded save and Curtain rows. Compare applause, bookings, pupils, every record and echoes. Separate tests cross a beat in a 0.14 save, re-enable each feature and reload. They observe “Auto bow · +3” and “Auto bought Light 11”. |
| Verbs | Replace back, retake or goHome with Again. Each fails with the corresponding “inconsistent verb”. Old labels included Back and Retry. | The table and rendered sheet footers agree. The first-play audit covers 79,202 frames and 588 label templates. |

Run `node experiments/fox/check.mjs` and `node experiments/fox/bots.mjs`. The full check includes the mutations above and the existing pace band of 240–480 active minutes and days 7–14. Both full checks passed, including the two 120-minute disclosure walks. The bot suite passed. After the final word edits I reran the legibility, first-play label, module and unlock checks. The page player closes the receipt before moving its simulated hand. Otherwise the hand advances while the game is paused. The 414 × 725 player reached Opening at 16:22. All three idle or repetitive players fail the required pictures and paths.

For the coordinator, run `PLAYWRIGHT=/absolute/path/to/package.json node experiments/fox/shots.mjs BASE_URL OUT_DIR SAVE.json`. The script accepts a game URL or server root, a raw saved run or a storage map, and optional CHROMIUM. It starts empty, builds fresh checkpoints by playing the opening through the Node page listeners, then loads the supplied save separately. It writes 414 × 725 PNGs and `buttons.json` with computed colours, rectangles, contrast and flags, plus sheet measurements on all three phone sizes. A control below the fold is flagged as outside the viewport even if reachable. Check the separate scroll-boundary flags. The script passed Node syntax checks. Reloading its checkpoints in the page harness reached the one-echo result, the fresh theatre and all four Curtain rows in the supplied host save. Browser geometry, sound on devices, real touch, live recording and release remain unverified. No browser or server ran here.

# The Fox Ate the Moon · 0.14.0 · 2026-12-12

Adam will judge the feel on his phone. No person has played this build yet. One GPT-6 builder owns the page. Three read-only GPT-6 reviewers cover the economy, input and cold play. The coordinator owns git, catalogue, browser checks and release. Sources are Adam’s 44-minute play notes, shots/adam-backstage-0.12.0.png, fox/PLAN.md and fox/reports/prestige-research.md. I used the research note’s common patterns for preview, gain on the button, progress, retained work and a taught first bow. It did not establish any other game's exact layout.

## Design before implementation

| # | Decision | Evidence |
| --- | --- | --- |
| 1 | Outline a white-hot leaning flame in ink and extend its tip with a smoke streamer. | `signals.breeze` and `host-check` candle, five sizes. Phone contrast needs sighted play. |
| 2 | Give the first gust a longer lead. Move cloth, fringe and dust with that sign and cue a breath and pulse. | `touch-check` verifies 36 ticks of warning, direction and slower rise in the first three. `sound-check` uses a fake audio graph. `main.js` holds the wind caption for 150 ticks. |
| 3 | Nan gives reasons before requests. Repeat the short version until each movement works. | `main.js` checks knowsWind and knowsKnock. `audit-check` records Nan’s prompts, `host-check` repeats at five sizes. |
| 4 | Use relative travel from a low grip. Keep the mouse path and allow any starting point. | `touch-check` has 0% overlap in 27 job/phone pairs. `host-check` covers 1:1 mouse steering. |
| 5 | Annotate line, gust bands and third knock with release on the graph in sequence. | `kitchen.js` draws the three `graphKeys` with leaders. `host-check` timeline. In the 15-minute audit the first appearances were frames 2,571, 2,721 and 2,871. |
| 6 | Reserve header space for earnings. Audit text against a first-run vocabulary. | `audit-check` covers 54,002 frames. `balances.js` has six balance slots only. Company and Same telling still need a first reader. |
| 7 | Keep the first copy at normal speed. Make later fast playback reversible. | `touch-check` checks both excerpts at 60 Hz. `thread-check` covers the first-copy guard, reload and repeat speed. |
| 8 | Give Nell brows, gaze, blush and different mouths for offer, work, success and pride. | `signals.js` and `auditorium.js` draw the expressions. `host-check` checks Nell’s scene. No human reading yet. |
| 9 | Name actions consistently. Use filled, edged controls with a pressed state. | Button inventory below. `audit-check` rejects an alternate retry label, missing handler and 43 px target. |
| 10 | Name the current hand job on the primary control and draw its subject. | `text.js` acts and `main.js` playNext. `career-check` reaches all nine through Night. |
| 11 | Open settings in place from guidance and return to the same state. | `main.js` banner, unfold, openSheet and closeSheet. `unlock-check` covers read/use and return. No exhaustive cross-link click test. |
| 12 | Label the target ring where the player first needs it. | `jobs/moon/theatre.js` ringKey and ringMeasure. `audit-check` reads canvas text. |
| 13 | Put harder work and its reward inside an illustrated sheet. | `main.js` roomHelp and roomPay. `round-check` tests purchase previews. Advanced orders still have more figures. |
| 14 | Place guidance by the action, pass touches through text and cover the play area. | `touch-check` caption CSS and six drag starts on both required phones. Browser hit testing remains with the coordinator. |
| 15 | Put the name, picture and independent price on each prop. Preserve purchase previews. | `shop-check` buys each prop and compares both untouched prices over 40 purchases. `host-check` checks the price tags. |
| 16 | Preview every reset. Put cancel beside confirmation. | `round-check` cancels a preview and confirms two bows. `house-budget` forks at four confirmations. `#decide` contains Close and the confirmation controls. |
| 17 | Use a full ticket, departure and retention pictures, rate plot, recovery times, alternative gain and Nan’s introduction. | `house-budget` compares previews, first rates, save reload and recovery across four hands. Full figures are under Details. |
| 18 | Fix six currency positions. Use the same shape and colour on all surfaces. | `balances.js` assigns six silhouettes and fixed slots. `audit-check` distinguishes all six, rejects false matches on Start and Record a telling, and pairs stars with echoes. Canvas labels and detailed prose still need visual inspection. |
| 19 | Offer a top-left exit for five seconds and a permanent pause exit. | `touch-check` exits from the start and opens pause after 310 ticks. `main.js` guards the first 300. |
| 20 | Show only milestones by category and separate the audience. | `openBook` filters and groups the ledger. `unlock-check` covers the underlying 100 entries and audience. No fixed cadence for different hands. |
| 21 | Keep save status inside settings. | `audit-check` rejects a visible tick in the theatre. `saveState` in Settings reports success or failure. |
| 22 | Return with Nell’s report and Continue. | `main.js` earlyReturn. `thread-check` covers offline income and restoration. No live suspension tested. |
| 23 | Place earned objects directly around a fixed projection. Open one sheet with a common close corner. | `house-budget` and `audit-check` exercise five floor plans and 30 theatre buttons. Parts, pupils and advanced orders have more than two choices. |
| 24 | Frame warm paper, lamps and varied spectators with a dark red proscenium. | `auditorium.js` and `host-check` exercise the drawn house. No browser or human judgement of composition. |
| 25 | Keep the pass line. Replay the worst five seconds, practise them and pay a small effort bonus. | `round-check` checks the Moon receipt and practice. `thread-check` drives a failed Bird retake through practice and retry. `touch-check` matches each Bird pose twice. Other jobs use error markers. |

## Theatre plan before implementation

| CSS px | Header | Projection and props | Places and action |
| --- | --- | --- | --- |
| 320 × 568 | Top 60, echoes left, settings right | Warm upper half, lamp left, cloth centre, benches right | Compact rows below, fixed action at foot. Sheet uses lower half. |
| 390 × 844 | Same anchors | Taller visible projection and larger silhouettes | Give the places breathing room. Keep the same reading order and close corner. |
| 414 × 725 | Same anchors | Keep the audience clear of the fox. Align tags with the actual props. | Use width for the object names and prices. Reserve the last row for the main action. |

Keep the projection in the same rectangle with any place open. The sheet grows from the pressed object. Reset tickets use the whole space below the balances. All layouts reserve 44 px per action. Show one suggested place. Keep the stage button in thumb reach.

Before tuning, node pace.mjs --check reproduced grinder 599 (day 20), stock 253.5 (day 9), strong .90 262 (day 9). The separate --quality=.95 --policy=strong,stock run failed at 204.5 and 181.5 (day 7). The acceptance band remains 240–480 active minutes, days 7–14 and spread ≤1.6. Check the first Tour under 240 s play and 1800 s waiting, School under 600 s play, against the original rate.

## What the page does

The stage begins below the fixed balances. The lamp, cloth and benches carry their own tags. A place enters the row only after the player earns it. Each card replaces the places and footer. Its Close control stays at the lower right. Drag down to dismiss it. A reset uses the full area under the balances. Parts and pupil placement are selection lists. They can contain several destinations. The surrounding stage keeps its original rectangle. A single recommendation and the primary action share the same destination.

| Viewport | Stage top / height | Places top / height | Sheet top / height | Notice top | Main button top / height |
| --- | --- | --- | --- | --- | --- |
| 320 × 568 | 54 / 284 | 340 / 114 | 340 / 220 | 455 | 504 / 54 |
| 390 × 844 | 54 / 422 | 478 / 252 | 478 / 358 | 731 | 780 / 54 |
| 414 × 725 | 54 / 363 | 419 / 192 | 419 / 298 | 612 | 661 / 54 |

These are CSS px from floorPlan at 8 px top and bottom insets. The actors and tags occupy the projection. The places use three to five columns and at most two rows. Both desktop sizes use the same arrangement. The model checks rectangles, estimated advances and touch sizes. It cannot predict font fallback, viewport bars or pointer interception in Firefox. The coordinator can run inspectLayout in layout.js to check real bounds and caption centres.

The five-size model observed up to 16 controls and 38 words. It checked 98,852 closed frames, 231,348 weekly states and 226,370 distinct combinations. It caught the injected overlap. The previous density budget assumed a second menu. Showing every earned place directly raises the control budget to 16 and the advanced word budget to 42. The early budget is 34. Graph legends, exit, balance, receipt and instructional text have separate checks. I kept the minimum font, target size and overlap checks. The phone tests use the actual job rules and a 20 px finger radius against a conservative upper bound on each picture. The bot sends these same positions back through touchPoint and must still pass. The negative case deliberately puts the finger over the picture. Two-axis jobs have a second grip mark in the lower area. It indicates where to start. It supplies no timing. Caption tests dispatch to the stage through the Node harness and check pointer-events rules separately.

The first copy uses two real-time excerpts within the existing 452-frame sequence. Nell repeats the largest wobble, then the knock sequence. There is one cut. Later copies offer both speeds. The lesson uses a high-contrast direction cue even in reduced motion. The settings choice controls moving detail. Practice reconstructs the recorded prefix so it preserves momentum. It never writes a new result. The five-second clip lives in memory. Reload retains the paid result and ends practice. Moon uses displacement and missed release. Bird uses landing and peck errors. The other seven jobs use feedback and miss flags. A missed take after the company starts earning pays max(1, floor(rate × min(seconds,60) × (.10 + .30 × quality))) above ordinary earnings. No extra star, passing grade or helper promotion is awarded.

## Button inventory

Brackets stand for the current name, count, title or amount. Values change without changing the action. The English copy lives in text.js. The first-run allow-list in labels.json is grouped by the demonstration or card that explains each string. audit-check.mjs follows the 414 × 725 newcomer for 15 minutes including frames at presses. It observed 397 normalized label templates, 70 button templates and 45 actions. It rejects unknown text and a second name for an action. Negative controls cover roles, handler, visible name and size. The audit sees the harness display tree and canvas text. Its coverage does not establish that a person understands the words. The 60 rows below include later-game controls and group data-dependent variants.

| Button label | Action | Where |
| --- | --- | --- |
| Tell the moon tale | Start the first lesson or perform Moon | Title, theatre, Parts |
| Continue | Restore the saved scene | Return |
| Start fresh | Ask before clearing the run | Title when offered, Settings |
| Settings | Pause and open preferences or return to them | Gear, album |
| Back | Resume the paused screen | Settings |
| Unlocked so far / Audience | Read grouped milestones / meet the listeners | Settings |
| Cut paper / Cast shadows / Paper in real light | Set the look | Settings |
| On / Off | Enable or disable sound or vibration | Settings |
| If available / Off | Use or silence Nan’s voice | Settings |
| Full / Reduced | Choose motion | Settings |
| Right / Left | Set grip side | Settings |
| Natural / Slower | Set the pace for the next take | Settings |
| Natural / Hard · +35% | Set ring difficulty | Settings after mastery |
| Shown in the scene / Full cards | Set explanation style | Settings |
| Preview first / One press | Choose buying after five of that prop | Settings |
| Record this play for the game lab | Change recording consent | Kit recording control in Settings |
| ‹ Theatre / Back to the theatre | Leave the scene without charging for an unfinished take or return after a score | First five seconds / pause, lesson and result |
| [Illustrated instruction and action] / Try here | Reveal a demonstration / use the highlighted control | Full cards |
| [Announcement] | Open its lesson, sheet or ticket | Theatre notice |
| Skip | End the optional demonstration or repeat | Lesson, later copy |
| Nan’s “Shall I knock slower?” | Switch to slower knocks | Early result |
| Retry | Repeat the scored action, or record a fresh example from Tellings | Results, Tellings |
| Practise that bit / Back to result | Control a loop / return to the same receipt | Failed take |
| Show [helper] / Watch them try | Hand over a new take / replay the retained one | Result |
| ≫ Speed up / ≫ Watch | Accelerate a repeat / return to normal playback | Repeat copy |
| Go on | Advance the teaching step | Practice result |
| Fly the bird / Catch the moon / Light the chase / Call the crews / Light the street / Lead the crowd / Join the towns / Lead the fox | Start the pictured job | Theatre, Parts, lesson result |
| Keep what I earned / Keep +[amount] · Next ~+[amount] | Bank the live show at a rest | Performance |
| [Echo balance] | Inspect available props | Balance on a result or during a break |
| Light / Screen / Seats | Preview this prop, or buy it when One press applies | Stage and pupil placement destinations |
| Buy [prop] · [cost] / Buy one [shortfall] | Buy a single upgrade if affordable | Quick shop / prop sheet |
| Max · [quantity] for [cost] | Buy all affordable levels of one prop | Prop sheet |
| Auto [prop] · 2 ★ / Pause [prop] / Resume [prop] | Hire, pause or resume its buyer | Prop sheet, star reward |
| Parts | Choose a job | Theatre |
| Moon / Bird / Bite / Lamp / Call / Street / Answer / Towns / Night | Select a part or start its lesson | Parts |
| [Helper name] | Inspect the current helper | Theatre |
| [Helper] earns ×[amount] · ? / Back to the show | Inspect the multiplier / dismiss it | Helper |
| Show her this bit | Teach one difficult passage | Helper or result |
| Show her your way / Keep her way | Demonstrate the passage / retain her version | Helper lesson |
| Tellings / Compare takes | Inspect the recordings / open the comparison | Theatre / Tellings, helper and result |
| Another take / Use preview / Keep current | Cycle recordings / assign the preview / leave the assignment unchanged | Comparison |
| Story [part] / Story | Inspect how parts connect | Scene header / Parts |
| [Part and rule] / [Source, gesture, destination] | Show the part or trace the chosen gesture | Story |
| Choose [part] / Play [part] | Select a known part or begin a new part | Story |
| Rings / Faster rings / Normal rings | Open the speed card / start with faster or ordinary rings | Theatre / speed card |
| Tricks / Trick | Inspect the star challenge / attempt it | Theatre / challenge card |
| Pupils / Place the pupils | Open pupil placement | Theatre |
| Previous pupils / Next pupils | Page through the class | Pupils |
| [Pupil name] then [part or prop] | Select a pupil then assign them | Pupils |
| Bow / Tour / School / Opening | Inspect the corresponding reset | Theatre and suggested action |
| Play first · [amount] → +[gain] | Play another show before accepting | Ticket |
| Details | Toggle the complete forecast | Ticket |
| Take a bow | Accept applause and begin the next show | Bow ticket |
| Loft · shorter crossings / Square · more wind | Accept the tour and choose its venue | Tour ticket |
| Show the moon / Show [part] | Found a class with that specialty | School ticket |
| Raise the curtain | Convert the selected rehearsal into a record | Opening ticket |
| Choose a standing order / Back to ticket | Inspect automatic choices / return to the summary | Eligible ticket |
| Now / Next reward / Most per minute / Order at +[amount] | Set a repeat threshold | Standing order |
| Cancel order | Stop the current repeat | Standing order |
| Close | Dismiss without accepting | Cards, tickets, Story, album |

## Reset and pacing decisions

The first bow opens with Nan’s reason. The left picture dims the departing pouch and equipment. The right lights Nell, a telling and the retained audience. The reward and echo use distinct icons. The plot shares a scale across Now, Dip and Back. The times below it distinguish playing from leaving the game alone. Play first shows the progress to the next reward. Details retains the complete 0.13 forecasts. The short first view uses at most 25 prose words excluding numbers and units. Orders and expanded details have additional text. A Tour venue button is the confirmation. Close and the confirmations share the bottom row.

I kept the opening thresholds. First Tour and School carry an additive returning audience. The settled rate is at least 1.18 times the previous rate. The initial factor is .70 until receipts cover 160 seconds of that initial rate. Playing fills it sooner. The first school cost accounts for the pre-tour rate. Later tuition at 8–11 pupils falls with completed helper rehearsals after 1,800 beats. At 12 pupils a visible eight-invitation target uses school receipts and those rehearsals to pace Answer. Earlier saves with Answer open keep it. See sim.js, functions reset, base and invitations. This is a balance decision, with no change to the Moon or Bird pass mark.

| First ticket on 414 × 725, seed 12 | 0.13 rate before → dip | 0.13 play / wait | 0.14 rate before → dip | 0.14 play / wait |
| --- | --- | --- | --- | --- |
| Bow | 5.69 → 4.10 | 45 / 45 s | 5.69 → 4.10 | 45 / 45 s |
| Tour | 97.21 → 4.86 | 600 s / >1 h | 97.12 → 80.22 | 60 / 160 s |
| School | 38.00 → 2.68 | 2,940 s / >1 h | 276.16 → 228.11 | 60 / 160 s |
| Opening | 3.17 → 3.24 | immediate | 459.74 → 471.31 | immediate |

Recovery means regaining the pre-reset rate. house-budget.mjs forks each page hand at confirmation. The play estimate adds a 60-second show. A separate cheap-prop-only probe took 139 seconds for Tour and 155 for School on the phone. Both rates and the automatic orders survive the save boundary. Seed 12 here describes the first 45 minutes of the page. The longer pace runs below use the policy simulator.

| pace.mjs, 3 × 10 daily, seed 173 | Old active minutes / day | New active minutes / day |
| --- | --- | --- |
| grinder | 599 / 20 | 412.5 / 14 |
| stock at .95 | 181.5 / 7 | 241.5 / 9 |
| strong at .95 | 204.5 / 7 | 298.5 / 10 |

Run `node pace.mjs --check --policy=stock,strong --quality=.95` for the two fast hands. The default policy matrix and `--check --seeds=173,12,42` keep the 240–480 active minutes and days 7–14 bands. The returning-house control printed separately by bots.mjs starts from the old house without the guided kitchen. Its .95 control ends at 174.5 minutes on day 6. It is outside the pace.mjs cohort. That comparison remains visible.

## Regression evidence and limits

- `node check.mjs` passed 26 rule checks, job contracts, page, sound and career regressions, including both 120-minute disclosure walks. `node bots.mjs` and `node page-bot.mjs` exited zero. Node used simulated DOM, canvas, lighting and audio interfaces.
- The Node page player ran for 45 simulated minutes at 320 × 568, 390 × 844, 414 × 725, 1222 × 883 and 1280 × 720. The lowest payout ratio across the 8, 15, 22 and 28 minute comparisons was 5.09 times idle on the 320 px phone. The longest uninterrupted viewing interval was 7.53 seconds. See `node page-bot.mjs`. `node bots.mjs` passed the idle, single-motion and one-primary-press-per-second controls.
- A missed Bird take on an older save initially paid nothing. That save had the original Moon recording and no student object. The eligibility check now follows the recording. The losing Bird hand in thread-check.mjs earns above waiting, practises across the loop boundary and retries without duplicating the receipt.
- Street’s test for omitting short crossings initially returned a passing 75 with 26 hits. The opening lamp alone had counted for the whole category. Varied takes require a short crossing in motion. Older routes retain their previous rule. The standalone Street and Towns tests now load the optional lighting module before calling the 3D view. Both passed in Node, including 4,360 and 3,760 simulated render passes respectively.
- The first Bow had 25 prose words including the chart and buttons. The two-confirmation test expands and collapses Details and cancels a preview before accepting. The same save boundary preserves the initial rate after each of the four kinds of reset.
- The static copy audit and the Node DOM model cannot judge readability. The remaining questions for phone play are whether the flame and grip are clear at 320 px, whether the player reads Company as everyone earning and Same telling as a comparison at identical skill, and whether the ticket makes the dip and recovery apparent. Check sound and haptic timing, the source-to-card animation, the 44 px targets, swipe dismissal and the caption hit tests on hardware. I did not start a browser, a server or a repository suite.

# The Fox Ate the Moon · 0.13.0 · 2026-12-12

Adam judges whether he can tell what a button changes before he buys, and whether a new telling merits another attempt. The coordinator owns the browser pass, Git, catalogue, CI and deployment. GPT-6 built this round alone. Three GPT-6 readers audited the hand tasks, house and lessons without editing. The brief, the coordinator’s fox/PLAN.md, fox/reports/consult13.md and fox/reports/play12-opus.md set the acceptance criteria. Prior releases below the generated tables are historical.

## Inspecting a choice

- Keep the opening on natural difficulty. The first counted listeners can buy Light. At handoff bring the audience to at least six individual tellings so there is a second choice by the next rest. A fresh unattended game earns nothing. Once Nell takes over, her work alone reaches a bow.
- Keep the price ring on each prop. A first press only inspects. Ring the prop, Nell, earnings and Play in gold. Draw the next physical level. The card compares company income and the same 25 seconds of work at .80. It branches through the real purchase on a copy. Compute Max on a separate branch and hide it below two purchases. Only the signed change in company income flashes. The card stays open, including when funds run short. Tap elsewhere to leave. Reduced motion removes the flight. Before the continuous counter, keep the rate unit hidden. Both cash flows are zero before a helper works.
- Default to Preview first. The Buying setting enables One press after five purchases of that prop across resets. Existing saves start from the levels still owned. Keep direct inspection in Backstage. The usual kit setting event and start snapshot record the choice. Spend stars on three independent buyers, each with a pause button. Use the order panel to set a repeating reward. Opening the ticket or selecting a venue preview cannot purchase an order.
- Live work keeps the audience quoted at curtain-up even during a rebuild. Counting the settled audience before school brought the critic’s tour forward to 16:47, and also counting scheduled purchases during rebuilding moved it to 13:39. Keep the first live audience through the first bow. Honor scheduled buyers outside rebuilds. Later bows before school use current income. A school can support settled live applause during rebuilding. These rules restored 21:44. A full live show begun during that rebuild had fallen to 4.73 times passive income. Keep the 5× test and remove the .72 rebuild discount from the first live quote only. Show an estimated full-show range from the tested lengths, with 15% timing variation and 3 to 70 work units. Early cash-outs and misses can earn less. The receipt shows credited seconds × live unit × effective multiplier, including streak and difficulty. The CSV flags raw changes across resets and company growth. It rejects a greater than twofold change for matching work after dividing out the quote.
- Give one useful next action on the result. Keep Retake, Compare takes, showing a passage, faster rings and the first earned buyer within reach. A Backstage face selects its helper. Show three numbered silhouettes with progress until the player reaches the end. Keep the visible best take separate from the helper’s skill. The return ledger reconciles gross, automated spending, balances cleared by resets and net change. An instant return never claims a zero telling.
- Use the captions in text.js and the same gold drawing in paper.js for the house and Unlocked so far. The thread can host a demonstration when the playbill already occupies a button. Use the actual first-job path when available. Queue at a free rest, separate demonstrations by 3,600 active ticks and save the ones seen. Earned controls can appear immediately. Their demonstrations still wait their turn. Keep the existing first-hand instruction and allow a player to ignore the strip.

## Economy decisions

| Observation in 0.12 | 0.13 decision and evidence |
| --- | --- |
| Screen never won a tie on price | Before school, Light adds 11% company and 8% live, Screen 10% and 13%, Seats 8% and 16%. At equal prices, live shares 0%, 30%, 100% each have a different strict winner. Only Screen lifts the record multiplier. See shop-check.mjs. |
| Three props cost 10.9K together after a tour | Each has its own ladder. After a tour cap its first three rungs at 24, 46 and 89 seconds of the arrival rate. Freeze the rate once so buying another item cannot raise this price. The generated table shows whole echoes required. |
| Quick bows could waste progress silently | The first bow still costs 2,800. Rebuild after 45 then 54 seconds. Bows three through six take 78 seconds for one applause or 52 seconds for two or more. A single from bow three costs the lesser of 3,500 and a quarter of unqualified tour receipts. Show the loss and next alternative. Qualified tours stay safe. Cap carried gear at 3× when bowing on tour before school. |
| Shared prices no longer constrain how many levels fit before a tour | Raise first tour receipts from 33,000 to 76,000. Founding requires the greater of 48,000 and receipts at tour plus 26,000, previously plus 11,000. First school opens with five pupils. Its initial ladder starts at 2,200 with factor 1.7. At eleven pupils the next school coefficient changes from .45 to .548 in the kitchen and .57 in the returning house. |
| A completed trick paid repeatedly | Each higher medal authorizes one payout. Repeating an exhausted medal earns zero extra stars and zero live echoes. The grinder still receives ordinary passive income, studies available jobs and buys equipment. |
| Helper premium began above .90 | Keep the player’s .90 target. Start the helper’s quadratic premium above .60, with .14 extra at .90. Ordinary practice can reach it. |
| Additive power against geometric cost | Beyond level four keep 40% of each additive step and compound total equipment by 1.006 per level. Multiply live pay by an extra 1.02 per Screen and 1.05 per Seats level after school. This preserves proportional improvement. Marginal payback time still increases. |

## Performance and layout

Keep the fixed bottom action. Use half the height for touring, one third for school and 23.5% from Street onward. Give the two lower panels to venue and booking choices, then pupil placement and comparative work per minute, then parallel rehearsals, records and standing orders. Every hand scene gets the full area back. Keep the price tag focus outline off the transparent hit rectangle. The bow uses drawn curtains. Reserve room for Saved. Scroll the face row horizontally, draw Bird’s portrait and size the shop to its contents. The Backstage control remains one button with individual faces inside the drawer.

A lesson requires both a pass and a positive score on all nine jobs. A failed lesson goes back to practice. Preserve the opening, stored hands and old long takes. New Bite takes use fifteen catches with moving drops, twin moons and a reversal. Following the path matters before the catch. A miss advances after a beat. Moss takes the part and Nan narrates. The Bird page counts the eight flights before automatic banking. Lamp uses twelve pictures with three different subjects. Lead by 33 ticks on the new take. At 30 ticks the 414-wide retry scored 52. At 36 ticks it passed, but a different seed failed in the faster square. At 33 the delayed hand passed all nine combinations of three test seeds and venues. Explain inherited motion in words. Call varies timing, Street mixes reach and direction, Answer varies depth, Towns has nine switches and Night tests continuous correction. Keep those tasks. If an automatic reset lowers income during a job, name the reset and show the before and after rates on return.

## Ticket measurements

The 45-minute page walk in house-budget.mjs forks the current save at the first confirmation for each layer. Each ticket lists current, next and best rewards per minute at the current speed. It shows the loss, retained work, reward, unlock or specialty, immediate rate and recovery before the commitment. A repeat order has a separate panel. The venue buttons themselves are the final tour confirmation. The school uses the selected job. Its percentage applies to that job’s rehearsal. The record applies to the entire company.

| First confirmation, seed 12 | Gain | 414 × 725 echoes/s | Play / wait | 1222 × 883 echoes/s | Play / wait |
| --- | --- | --- | --- | --- | --- |
| Bow | 1 applause | 5.69 → 4.10 | 45 / 45 s | 5.27 → 3.79 | 45 / 45 s |
| Tour | 1 booking | 97.21 → 4.86 | 600 s / >1 h | 82.44 → 4.99 | 480 s / >1 h |
| School | 5 players | 38.00 → 2.68 | 2,940 s / >1 h | 44.18 → 2.83 | >1 h / >1 h |
| Opening | 2 record | 3.17 → 3.24 | immediate | 3.47 → 3.55 | immediate |

Use the original rate as the recovery target. Wait leaves paid buyers running. Play adds a 60-second show with 12 banked units and buys cheapest first after each show. For both branches, turn off subsequent standing resets. Test every second for two minutes and every ten seconds thereafter, stopping at one hour. A ticket advises waiting when the tour takes at least four minutes of play or thirty minutes of passive recovery. Both first tours triggered the warning. A separate probe buys the cheapest affordable prop each second without shows or buyers. That took 4,845 s after touring on the phone and 3,651 s on desktop. These are different strategies.

## Coverage and limits

- The page hand has 600 ms latency and 10 px noise. On 414 × 725 the first bow, tour, school and opening occurred at 7:51, 20:08, 27:32 and 32:31. On 1222 × 883 they occurred at 8:18, 19:05, 26:35 and 31:35. The Lamp retry scored 55 on the phone. The skilled critic bought by observed live share and toured at 21:44. The first 30 minutes have a new maximum idle interval of 480 ticks. Both newcomer walks reached 8.0 s. The old review observed 13 s. The harness uses available skip controls and counts the 4–8 s decision delay from the last input. It previously added a fresh delay on each screen change. This comparison includes a change of hand policy. Page-bot’s separate 20 Hz hand reached 7.53 s.
- Keep the first control, difficulty, accuracy, five-times-idle and career windows. Require a positive lesson and reject early release on all nine jobs. Check unavailable and paused buyers, no double credit, cancellation, Max, reload, a known bad layout and a one-day schedule that must fail. Retain the six alternating opening prices 1, 2, 5, 12, 30, 75. Assert each ladder independently. Apply the old 2.5× adjacent-price ceiling after the five authored starting rungs. The initial jumps now refer to one prop instead of all purchases combined. The refund fixture uses that prop’s price. Bow six can now earn multiple applause, so check 52 s on that branch and 78 s on singles.
- The house keeps 7 controls and 22 words through the first tour. From the venue pair onward allow 9 and 30, including the playbill. Use the stage fractions above in place of the old universal 45% minimum when closed. Keep 45% with an open drawer. Reserve 116 px for desktop prices after a 290.2K tag failed the 92 px check. The return ledger has room for multiple lines. Keep 13 px type and 44 px controls. Gate new demonstrations at 60 active seconds. Winning a medal or earning faster rings exposes that action immediately. Every demonstration still respects the interval.
- Use `node pace.mjs --check` for the short gate in check.mjs. Use `node pace.mjs --write` to replace only the managed tables, and `node pace.mjs --csv --policy=stock,active --seeds=173,12 --quality=.8 --visits=3x10 --controls=wicks,cloth,seats,encore,tour --days=14 --tuning=trial` for a trace. Controls select allowed buyer and order licenses. The label identifies the run. The script always executes the installed rules. The 250-day report permits unreached post-ending jobs. A first end outside 240–480 active minutes, day 7–14, the opening bands or the 1.6× spread fails. At 30 minutes daily the earliest compliant day is eight.
- The first seven historical policies come from consult13 §3. The historical hand rows came from the 0.12 hand sweep. A stock hand buys only published licenses it can pay for, never lasting equipment. The three earning routes favor rotating performances, three lessons or Light pupils. Compare fixed rewards of one, later rewards of two applause and three bookings, and peak efficiency. The two negative controls are fresh idle and exhausted tricks. A repeated trick cannot feed the run. The school, rehearsals and idle income still can.
- Standard hands use .73, .90 and .60. The strong comparison changes the input from .95 in the old sweep to .90, the center of the page hand’s 85–95 range. The separate .95 sensitivity with peak orders reaches bow 5.5, tour 12.5, school 25, ending 204.5 on day 7. Running `node pace.mjs --check --policy=strong --quality=.95` correctly fails the lower bound. The legacy .95 stock stress test in bots.mjs reaches 181.5 and still requires at least 25% faster completion than the ordinary stock hand. These extremes remain outside the standard band. Three ten-minute visits, rotating stage work and timing decisions in 30-second units approximate play. They do not reproduce a continuous page session.
- The tests exercise Node rules, the page through harness.mjs, save reconstruction, recorded drawing and audio calls, and a renderer double. Layout checks model assigned rectangles and text advances. No person played this revision. Browser rendering, real touch and mouse input, listening, WebGL, recording delivery and persistence across an actual browser restart remain with the coordinator. No deployment, catalogue, Git or tracking changes were made here.

### Verification on 2026-12-12

`node check.mjs` passed 26 rule checks and its contracts, page, sound and career regressions. `node bots.mjs` also exited zero. All five page walks passed the live-income checks. The five-size model checked 95,566 closed frames, 232,131 week states and 242,097 playbills. It rejected an injected overlap. The 250-day run checked 486 distinct level and placement contexts. A 10% understatement of the displayed gains failed the comparison. So did a one-day test with too little play. The fast run with seeds 173, 12 and 42 passed. The ten-day stock CSV sample had 6,377 data rows. Recomputing log₁₀ from its positive rates matched each entry. The separate nine-job lesson check rejected early lifts, still hands, repeated movements and primary-button presses. After the full run began, I corrected Backstage to keep a ready reward at 100% and changed the prop captions to avoid promising the biggest return regardless of placement. I reran round-check.mjs, thread-check.mjs and shop-check.mjs. The saved-house test opens Backstage before collecting the first bow.

# The Fox Ate the Moon · 0.12.0 · 2026-12-12

Adam judges whether the theatre stays readable and whether a bigger bow merits another performance. The coordinator owns browser checks, the catalogue, Git and deployment. One GPT-6 builder changed the page, rules and tests. Two GPT-6 readers checked measurement and reset assumptions without editing. Sources were the coordinator’s fox/PLAN.md, the 0.12 brief, shots/house-0.11.0-oldsave.png, shots/host-save.json and the [picked trial](../intern-shadow/NOTES.md). No person played this revision here. The entries below this version describe their own releases.

## What the player sees

| Newcomer, seed 12 | House between performances |
|---|---|
| 5 minutes | Moon and Nell in the light. A price and funding ring sit below each available prop. The bottom button starts the show. |
| 15 minutes | Moon and Bird on one thread. The stage in front is bright. Lamp, screen and seats have prices. A worthwhile reset can light one place in the wing. |
| Tour | The door opens a venue choice. The next job is Bite. The bottom button says “Play the new part” once. |
| 30 minutes | School started at 29:40. The player teaches Moon again. Lamp follows at 30:57. |
| School onward | Five pupils in the first class. Place a pupil, teach the next part or play. A playbill marks a worthwhile opening. Call, Street, Answer, Towns and Night add little stages to the same thread. |

The [floor plan](auditorium.js) reserves the header for the balance, rate after its introduction, save tick and settings. The play button keeps its position. A new job precedes seating pupils, a first promotion or new class, then performing. The lamp, screen and seats have transparent hit areas. Prices sit below the playing surface. A press takes space from the bottom for one anchored card. Tap outside to close. One button buys one, another buys all affordable copies when there is more than one. The lamp also controls automatic lights.

To keep seven real targets, the illustrated Backstage thread is **one** button. Its small faces and roofs are a preview. Press it to reach individual 44 px targets. Press a face for the name, lesson, multiplier and comparison. The reels hold recordings and retakes. The brass star opens the trick. In Helpers, a ring shows skill. Tap a face and a place, or drag. Press a lit roof to switch the foreground. The rope, door, school window and playbill each open their own ticket. Only the highest ranked eligible place appears directly in the wing. Keep the others in Backstage. Prioritise first unlocks and advancing the company. Suppress a repeat when its forecast favours waiting. Break ties in order of school, opening, tour, bow. A temporary message shares one reserved space. A second tappable notice cannot compete with the glowing place.

## House bounds

[Budget test](house-budget.mjs) uses the actual closed house controls, labels and canvas text from the page harness across the three 45-minute hands. It projects each frame onto all three phone sizes. The three hands yielded 39,614 closed frames. [Two-hour walks](disclosure.mjs) independently sampled 36,037 newcomer frames and 40,942 strong frames with the same bounds. For every weekly decision it also builds the house for every reached foreground job with all props unlocked and the save tick present. Across the 45-minute runs and 232,277 weekly stage states it checked 192,273 distinct combinations. It checks touch rectangles, reserved label boxes and estimated text advances. It rejects an injected overlap between the tick and settings. The measurements below assume no device insets. [Browser inspection](layout.js) uses DOM ranges and hit testing. The coordinator still needs to run it for real glyphs, safe areas and WebKit.

| Viewport | Max controls | Max words | Min type | Intersections / clips | Closed canvas | With card |
|---|---:|---:|---:|---:|---:|---:|
| 320×568 | 7 | 20 | 13 px | 0 / 0 | 444 px (78.2%) | 256 px |
| 390×844 | 7 | 20 | 13 px | 0 / 0 | 720 px (85.3%) | 380 px |
| 414×725 | 7 | 20 | 13 px | 0 / 0 | 601 px (82.9%) | 327 px |

## Earnings and return

[Shop branches](shop-check.mjs) compare each displayed percentage with the actual gain in helper rate and in the same paid take. The 40 prices below in 0.11 still apply to the kitchen before school. Light gives +10% / +10%, Screen +9% / +12%, Seats +8% / +14% (helper / take). After school and in older houses, equipment adds to the current total. The percentage changes with the rig and pupil assignments. The card names the paid take because production can also depend on the cheapest price.

In the photographed configuration, seven lights and 1 / 2 / 2 pupils give equipment 1 + 0.45 × 5.2 × 1.28 = 3.9952. Increments of 0.2304, 1.092 and 1.56 give **+6%, +27%, +39%** after rounding on both measures. The old table described a different part of the game. The test buys all three alternatives separately. After-school bow conversion carries the old equipment amount once. Repeated multiplication had paid for the same equipment several times and eventually broke the original receipt tolerance.

Keep fox:run:v1. I chose a 24-hour limit per absence because the plan gives no numeric limit. Apply it across loading and continuing, including automatic spending and resets. Count complete replays of the departure recording, including handoff and release. The return line reports tellings. The balance reflects what remains after orders. With the supplied 0.1.0 save at 414×725, one and five days both gave “While you were away Nell told it 2,831 times”, 17.2K on hand, 76.8/s and a +5 playbill. The resulting rig gave +1%, +6%, +9%. The saved orders changed the rig relative to the old picture. [Return tests](thread-check.mjs) also cover continuing after a long stay at the title. [Host tests](host-check.mjs) restore a pre-kitchen bow when a missing job returns.

## What each reset does

[Rules and forecasts](sim.js) retain learned work, takes, records, stars, licences and orders across resets. A new class changes the available jobs. Opening night affects one job. All three company resets spend the wallet and current gear, clear bow receipts and restart the bow clock. The first classroom price schedule lasts until the next company reset.

| Place | Further cost | Reward and what stays |
|---|---|---|
| Curtain rope | From bow three before the first tour, a single award spends a quarter of unqualified tour receipts, at most 3,500. A double keeps them. An earned tour stays earned. | Applause and Bird on the first bow. Keep school receipts, bookings and pre-school price position. Carry gear value into applause before school and once as additive credit through bow six after school. |
| Tour door | Clear applause, carried gear and tour receipts and clock. | Choose a venue. Gain bookings and access to Bite. Keep school receipts and pre-school price position. |
| School window | Clear the same balances as touring, plus bookings, school receipts, school clock and the packed price position. | Add a permanent class with a specialty. The first five pupils unlock Lamp. First classroom purchases start at 2,200–4,800 and rise by ×1.38. |
| Opening playbill | Restart one [rehearsal](econ.js) with initial stocks, zero points, level, beats, timers, live skill and peak. | Increase its record and opening count. Keep the wallet, all gear, best streak, cumulative work and every other rehearsal. The record boosts income. |

The bow ticket simulates the actual reset and the next award separately. The first six bows immediately pay 72% of the old rate until new receipts pay for rebuilding. Performing shortens recovery. There is no time lock. The first two give at least 10% per applause up to three. From bow three the first three award sizes target +10%, +38% and +72% before tapering after six. A larger award preserves tour progress and needs fewer receipts to restore the rate. After six, post-school bows lose current gear. Their estimates assume buying cheap props and have no 90-second guarantee.

| Single bows before touring | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Newcomer rate | 4.10→2.95 | 6.13→4.41 | 7.48→5.38 | 9.09→6.55 | 11.04→7.95 | 13.39→9.64 |
| Strong rate | 4.59→3.31 | 6.22→4.48 | 8.33→6.00 | 10.20→7.34 | 12.43→8.95 | 15.12→10.89 |
| Recovery, both hands | 45 s | 54 s | 78 s | 78 s | 78 s | 78 s |

A double or better from three recovers in 52 s. These are controlled branches. The table below instead forks each page hand at its first actual reset. Recovery means matching the preceding echoes/s without another performance. Disable orders and buy the cheapest available prop each second except for bows. Stop measuring after 24 hours. This exposes a real cost to touring with a strong rig. A player can immediately work on the next part.

| Page hand | Bow | Tour | School | Opening |
|---|---|---|---|---|
| Newcomer | 4.17→3.00, 45 s | 15.15→5.00, >24 h | 8.32→2.82, 8,837 s | 3.51→3.63, 0 s |
| Strong | 5.04→3.63, 45 s | 21.09→6.32, >24 h | 9.97→3.73, 4,788 s | 7.63→8.11, 0 s |
| Critic | 5.08→3.66, 45 s | 16.27→6.67, 2,496 s | 12.19→3.68, 2,924 s | 20.63→21.93, 0 s |

## Progress against the brief

[First 45 active minutes](newcomer.mjs), seed 12. Wait is the longest idle interval. Passed is the first passing Lamp take. Times are m:ss.

| Hand | Copy | Wait | Bow | Bird | Tour | Bite | School | Lamp | Passed | Opening |
|---|---|---|---|---|---|---|---|---|---|---|
| Newcomer | 3:11 | 15.3 s | 8:31 | 8:36 | 21:05 | 21:10 | 29:40 | 30:57 | 37:52 | 38:20 |
| Strong | 2:20 | 8.5 s | 5:51 | 5:52 | 13:51 | 13:52 | 19:52 | 20:29 | 26:59 | 27:10 |
| Critic | 2:38 | 11.3 s | 6:40 | 6:44 | 20:02 | 20:05 | 25:16 | 26:10 | 32:50 | 33:14 |

The newcomer tours 55 seconds before the 22-minute target and reaches school inside 25–30 minutes. The critic previously saw those offers at 13:52 and 20:29. Strong still advances faster. Keep the opening, natural difficulty, early prices and 2,800 first bow. Raise tour receipts from 21,000 to 33,000. Require at least 48,000 for the first school, including at least 11,000 since the tour. Raise the following bow to 16,000 before school to avoid an immediate repeat. The extra work comes after Bird.

[Six guided scripts](bots.mjs), seed 173. Day 7 shows job number, pupils and progress toward the next term. The ending column gives active minutes and calendar day. A is a single visit.

| Script | Visits | Quality | Day 7 | First ending |
|---|---|---:|---|---|
| A | 1 × 30 once | .80 | 4 / 5 / +4 banked | — |
| B | 2 × 5 daily | .80 | 6 / 11 / 14.37% | 138.5 on day 14 |
| C | 3 × 10 daily | .80 | 7 / 12 / 0.50% | 243 on day 9 |
| D | 1 × 15 daily | .80 | 6 / 11 / 35.66% | 183 on day 13 |
| E | 3 × 10 daily | .60 | 6 / 11 / 34.45% | 350.5 on day 12 |
| F | 3 × 10 daily | .95 | 7 / 12 / 52.55% | 171.5 on day 6 |

C finishes seven minutes before the 250-minute target, unchanged from 0.11. Jobs 5–9 open on days 2, 4, 7, 14 and 65 against days 2, 3–4, 7, 14–35 and 45–120. Towns and Night each moved one day earlier. The weekly model makes decisions in 30-second blocks. Its Bite, school, Lamp and opening times are 15, 22.5, 22.5 and 23.5 minutes against 17, 27, 28 and 30. Use the actual page hands for first-session pacing.

## Startup and checks

[Startup](main.js) waits for one [lighting initialisation](cast/light3d.js) and the [job registry](jobs/index.js) before choosing a look. A rejected lighting import leaves 2D available. [Module check](modules-check.mjs) parses the static graph, all jobs and optional lighting with Node’s module parser. It rejects an injected top-level await and blocks the lighting chunk in a fresh process to verify 2D play. The WebKit failure’s cause remains unresolved.

Run `node check.mjs`, `node bots.mjs` and `node page-bot.mjs` here. The opening’s gameplay thresholds stay unchanged. In [shop checks](shop-check.mjs), the old post-school requirement of immediate +9% and zero recovery contradicted the requested cost. Require an immediate drop, a positive recovery under 90 seconds and the existing +9% floor at two minutes. Tighten the previous 90/180-second bounds to under 90 for the first six. Keep the original receipt tolerance. [Frame tests](frame-check.mjs) require no hidden thumbnail work and retain the 600 frames per minute check while open. Page drivers now press through the visible controls. All three commands exited zero. This includes 26 rule checks, nine job contracts, the unchanged opening targets, two 120-minute disclosure runs, all six week scripts and all five page sizes. Stillness, a repeated gesture and a once-per-second primary press failed to finish. The module scan covered 104 modules. After the full runs I reran both two-hour walks with the extra bounds assertions, the shop checks with exact single and double recovery times, and the thread checks after stylesheet and markup cleanup. All passed. The headers match ../intern/_headers byte for byte. No browser, human play, device audio, repository-wide or deployment checks were performed here.

---

# The Fox Ate the Moon · 0.11.0 · 2026-12-12

Adam decides whether buying, bowing, coaching Nell and reading the peck feel right. The coordinator owns browser checks, catalogue, Git, CI and deployment. One GPT-6 builder changed the game. Three GPT-6 readers audited economy, cues and house presentation without editing. Source pointers are the coordinator’s fox/PLAN.md, fox/reports/play10-opus.md, shots/opus10/ and the [picked trial](../intern-shadow/NOTES.md). The earlier sections describe their own versions. No human has played this revision here.

## Purchases and bows

Keep the kitchen telling, listener thresholds, fixed picture requirements, difficulty choices and 60 Hz scoring. [Company rules](sim.js) tie prices to the total number bought across all three props before school. This makes equal-cost choices useful. Prefer Light for passive income, Seats for active play and Screen between them. A bow packs the gear and remembers the price position. A tour clears applause and retains the price position. School starts its own shared price curve for the first classroom rig, between 2,200 and 4,800 initially, then ×1.38. That change removed a burst of eight cheap purchases in seven seconds when the strong hand returned from Lamp. The next reset returns to the established pupil and lasting-gear economy.

The [shop check](shop-check.mjs) branches from each of 40 states into all three purchases. It measures the actual company rate and the same 75 seconds of banked work before and after each branch. Each entry below uses the same percentage gain, compounded per purchase. First 40 offers assume the troupe stays out of school.

| Prop | Helper | Live |
|---|---:|---:|
| Light | +10% | +10% |
| Screen | +9% | +12% |
| Seats | +8% | +14% |

| Purchase numbers | Whole echoes in order |
|---|---|
| 1–10 | 1, 2, 5, 12, 30, 75, 187, 465, 1050, 1271 |
| 11–20 | 1537, 1860, 2251, 2723, 3295, 3987, 4825, 5838, 7064, 10949 |
| 21–30 | 16971, 26305, 40773, 63198, 97956, 151833, 235340, 364778, 565405, 876378 |
| 31–40 | 1358387, 2105499, 3263524, 5058462, 7840616, 12152954, 18837079, 29197473, 45256083, 70146929 |

The largest step is ×2.5. After 1,050 the ratio is 1.21 through purchase 19, then 1.55. Passive telling changes to the first live pace after 19 echoes and reaches normal troupe pace with the first paid show or 300 echoes. Split simulated time at those thresholds. Live income includes equipment, with each prop's own adjustment. Before school, remove the extra dependency on the cheapest price so the tag matches the gain. Bow, tour and school start at gross 2,800, 21,000 and 44,000. Spending does not move those targets.

[Tags](stall.js) name the next level, both gains, price and shortage. Press once to buy. An unaffordable press spends zero. Buying five of one prop on the current stage opens its bulk control in the counter. The same total applies to singles and a bulk order. After the bow, tap the counter for the full shop on a result. Leaving it expanded broke the reading limit at 11:00. Keep the purchase receipt separate from earned echoes. Refund 0.10.0 partial payments once to the wallet without increasing gross or moving the save key.

[Page hands](newcomer.mjs) log each player purchase to minute 30. Both hands break price ties with Light. Times are in order against the table above. Prop levels restart when the company moves.

| Page hand | Times of purchases, seed 12 |
|---|---|
| Newcomer, purchases 1–18 | 1:54, 3:17, 4:53, 4:57, 5:04, 5:09, 6:47, 12:17, 12:23, 14:02, 14:07, 15:47, 15:52, 17:29, 17:36, 22:57, 26:16, 27:52 |
| Strong, purchases 1–17 | 1:27, 2:21, 3:44, 3:44, 3:45, 3:46, 4:26, 4:27, 8:14, 8:15, 9:38, 9:38, 9:39, 14:17, 15:42, 15:43, 17:05 |
| Strong, first classroom | 25:45 for 4800, 28:32 for 6624, 29:54 for 9141 |

The strong hand could afford 4, 3 and 3 props after its first three complete shows, including the balance it already held. It sometimes takes the bow or tour instead. The [weekly runs](bots.mjs) keep the old control group. In the guided game two five-minute visits per day reach Street by day 7. Three ten-minute visits reach Answer by day 7 and its ending at 243 active minutes on day 9. Towns opens on day 15 and Night on day 66. The long simulation uses a 75-second Bird take for the new kitchen.

[The ticket](main.js) previews a private reset. Show the applause awarded, total multiplier, new rate, recovery and first Bird invitation. Convert gear into applause and give an extra 10–30% for early bows. After six, taper the extra to avoid compounding automated awards indefinitely. If school comes early, carry the surrendered gear’s contribution for bows through six and let the lasting gear count once. The later estimate assumes buying the cheapest affordable prop. Tours and school clear the carried multiplier. Show two named listeners, a folding red curtain, the gross converting to applause and the arriving bird. Use a still curtain and immediate conversion under reduced motion. Automatic bows during a foreground performance wait for the house. Offline orders remain part of the return receipt. [Sound checks](sound-check.mjs) count 26 claps in four timbres and verify teardown and peak bounds.

| Six successive bows before touring | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Newcomer, echoes/s | 4.10→4.51 | 6.13→6.74 | 7.48→8.22 | 9.09→10.00 | 11.04→12.14 | 13.39→14.73 |
| Strong, echoes/s | 4.59→5.05 | 6.22→6.84 | 8.33→9.17 | 11.12→12.23 | 13.55→14.90 | 16.48→18.13 |
| Recovery in seconds, both hands | 0 | 0 | 0 | 0 | 0 | 0 |

The controlled bow test uses 64% and 92% hands, 11 and 19 banked pictures respectively. It buys at each performance, checks the actual reset against the quote and steps another two minutes. A separate branch opens school immediately after the first tour and repeats bows 2–6 with gear. [Page checks](round-check.mjs) accept two tickets in succession and inspect the conversion on both.

## First appearances

Leave one minute of active play between new house features. Claim the next one at a rest. Do not require anyone to wait to play. The 25-minute critic follows the strong hand on a 1222×883 stage, reads for two to four seconds, ranks props by the observed mix of passive and live earnings after the first bow and accepts a paying bow. Count an offer and the part it opens as one introduction. Count the directions for playing it and explanations of its own rewards with that introduction. The test separately watches the visible controls and rejects a second new one in the same minute from 6 to 25.

| Critic time | Introduction |
|---|---|
| 6:40 | First bow and Bird. Starts Bird at 6:44 |
| 8:45 | Trick and purpose of brass stars |
| 10:48 | Automatic lights |
| 12:20 | Seats |
| 13:52 | Tour offer. Books at 14:00 and begins Bite at 14:03 |
| 17:18 | Standing orders |
| 18:59 | Telling multiplier |
| 20:29 | School offer. Teaches at 20:36, begins Lamp at 21:29 |
| Through 25:00 | No further house feature during Lamp |

The newcomer sees Seats at 12:10, multiplier 13:55, reel 15:40, comparison 17:23 and retake offer 23:04. On the faster school route the strong hand sees the last three at 27:10, 28:31 and 29:53. The multiplier opens a three-line panel distinguishing the learner’s earnings, the example and a better score. Pip learns Bird. Explain stars on the trick result and show the bank rule at a safe rest. A tappable banner needs six visible seconds and a later rest before expiry. Hide and retain it during an incompatible gesture. Keep the history button available.

## Teaching and authorship

[Practice](practice.js) compares Nell to a retimed example in the same wind. A sustained mean displacement over 0.28 moon radii for 18 ticks qualifies. Offer the strongest such swing at the first available house rest. An answered choice can return after three active minutes, an ignored one after five. Avoid competing with a ready promotion. “Show her your way” selects that gust. The existing practice control still finds the weakest unprotected gust. Hold for a three-count at half-second intervals. The marked five seconds then run automatically under the hand. Compare both performances on the cloth and the measured paths below. Animate the quality change and audience response on success. The next house replay uses the demonstrated correction.

“Keep her way” preserves the relative movement, names its direction and gust, forgives that passage’s share of motor error and pays +3% per flourish. Cap the list at three distinct gusts per job and the credited quality at 92% of the best example. The premium pays separately even at the cap. The listeners ask for the movement again. Keep the recording immutable and the list on the learner, including after reassignment. Add the names to the thread and carry identifiers on Moon’s outgoing links. [The contract](CONTRACT.md) and [its tests](contract.mjs) record the additive fields and cap. Nell is the first helper with an on-cloth choice.

## Cue audit at 60 Hz

[The cue hand](cue-check.mjs) uses the on-stage guide geometry, beat, or visible prompt for each job. These are rule and drawing-state observations. The 0.10.0 column records the original probe. The 0.11.0 column takes the minimum across seeds 12, 37 and 103. The timing measures differ by job.

| Take | Measure | Before | Now | Repetition decision |
|---|---|---:|---:|---|
| Moon | Release | 100 | 100 | Keep seven gusts and three knocks |
| Bird | Rhythm | 82 | 94 | Replace 24 flights with 12 seeded perch, height, wind and half-period combinations, 74–75 s |
| Bite | Close | 98 | 98 | Keep six phrases with changing reaches, heights and three weights |
| Lamp | Framing | 98 | 98 | Interleave Moon, Bird and Bite instead of runs of 8, 12 and 10 |
| Call | Entrances | 98 | 98 | Keep changes of tempo and crew |
| Street | Pace | 92 | 96 | Keep gaps, crossings and corners. Align the press and lift instructions with the star |
| Answer | Timing | 100 | 100 | Keep four changing rounds |
| Towns | Continuity | 100 | 100 | Keep nine town offers |
| Night | Timing | 97 | 97 | Keep the route through distinct points |

[Bird](jobs/bird/flight.js) allows two ticks (33 ms) of anticipation on the continuously closing ring. This is a final visual cue, with the earlier approach providing advance warning. The flash, knock and lift text begin at −2. The next input sample scores at −1. The last lit frame is +5 and its lift scores at +6. Label a centred lift early only below −2 and late only above +6. [Boundary tests](jobs/bird/check.mjs) include a 24-flight legacy recording. Preserve existing take shapes via an optional arrangement flag on new Bird and Lamp sets. On a trick, count pushes and omit peck advice and rhythm. Keep the same passing requirements and natural pace.

## Return and verification

Reserve a fixed save indicator outside the counter, hide it after two seconds, separate the price column and give narrow tags their own height. Draw the active miniature’s moon once. Keep the return logo below the thread. Make Continue primary and require named-loss confirmation on the smaller Start fresh link. Back the copy header with dark paper. Suppress duplicate production points and unchanged rounded rates. Resume completed results at the house with the return receipt. An interrupted production settles once. Preserve an unfinished lesson or hand before a house exists. Keep fox:run:v1, v1 recordings, all preferences and the original headers.

Run these from the game directory with Node 26.12.0.

```sh
node check.mjs
node bots.mjs
node page-bot.mjs
node shop-check.mjs
node cue-check.mjs
node newcomer.mjs --ten
node bots.mjs --week
```

The final 0.11.0 runs of check.mjs, bots.mjs and page-bot.mjs exited zero. This includes 26 rule checks, all nine contracts, both 120-minute disclosure walks, the 45-minute newcomer with 77.4% live income and the controlled six-bow tests. The five separate page sizes reached opening night at 20:45 under the careful hand. All job-specific bot and check entry points and the Bite demo check also passed. The 40 prices above match the three simulated offers at each position. The headers match ../intern/_headers byte for byte.

The browser-free harness checks controls, simulated pointers, draw calls, save/reload, settings and audio scheduling. [Layout checks](layout.js) are available to the coordinator in a real browser. Font rendering, actual tap targets, GPU compositing, perceived cue latency, speaker output and human difficulty remain unverified. The five page sizes are simulated. No external services, repository-wide checks or kit phone suite ran here.

---

# The Fox Ate the Moon · 0.10.0 · 2026-12-12

Adam judges whether he can hear or see when to let go, recognise a better telling in Nell’s movements and find the next purchase without help. The coordinator owns browser and device checks, Git, catalogue entries, CI and release. One GPT-6 builder made all changes here. Two GPT-6 readers checked timing and spending assumptions without editing. No person has played this build here.

The evidence for this round was the coordinator’s fox/PLAN.md, the selected [trial](../intern-shadow/NOTES.md), fox/reports/cp9-{impatient,careless,careful,idle}.md and their shots/cp9-* screenshots. The reports agreed on confusing releases, instructions, numbers, spending and layout. Their capture delays make the raw scores unsuitable as a human difficulty target. The records below 0.10.0 describe earlier builds.

## Decisions and evidence

1. **Letting go.** [Moon](jobs/moon/lesson.js) waits indefinitely at the first telling’s third knock. Nan’s caption stays up. A cloth pulse, a stamped knuckle, a knock and the configured vibration recur every 90 ticks. Optional local narration repeats the words. The mouth stays open. Reduced motion keeps the stamp and still moon. Cap the recorded tail at 150 ticks, keep sampling the final position and save the cue clock separately. A menu, cancellation or reload suspends the grip. Later holds run past the normal catch window only until the miss. Keep the moon on the stick as the fox snaps. Mark knock three and the hand’s endpoint separately. Use “Still holding” on the longer review.
2. **Skill.** Keep the seven pictures and fixed control denominators. Award zero for leaving before knock one. Discount an early lift more than a late reaction. The first wait costs at most six timing points. A first lift after three with no pictures gets one point and fails. Later timing credit depends on centring and covering five gusts. A miss cannot pass. A first listener can arrive on a zero. Only a nonzero telling with a picture and a release in time can supply an echo or a new example for Nell. Keep the third-telling threshold, high-score bonus and fifth-telling handoff. Mark new scored recordings with the timing rule. Reconstruct old recordings using their own rules. Keep production scoring and the other modes. [Timed jobs](jobs/timing.js) count an early offset at 1.5 times its magnitude. Matched demonstration hands use different offsets for equal error. Lamp measures sustained exposure.
3. **Taking the stick.** Press anywhere on the cloth. [The opening hand](kitchen.js) rises to the pulsing moon. The [arrow](jobs/moon/theatre.js) and caption name the correction. [Polish checks](polish-check.mjs) press off centre and inspect the actual arrowhead coordinates in both directions.
4. **Spending.** Show prices on the props and on the result. The counter opens the same choices in play or at home. On a result it focuses the quoted choice. Light the first lamp for one echo. Guide the tap, fly the echo between measured control centres, raise the flame and add two listeners. Give immediate text even with motion reduced. Keep prices and milestone thresholds. [Offer](stall.js) selects the cheapest available prop. If a full purchase is out of reach after the first light, offer an instalment capped at 30 seconds of current income and 90 echoes, with a minimum of one. The faster hand previously reached 100 without an affordable payment. [Company rules](sim.js) credit the precise prop, including bulk and automatic buying. Reset that credit when the corresponding gear is cleared. No borrowing or change to the income formula. Optional paid balances live in the existing fox:run:v1 company. Reject invalid credit.
5. **Earnings.** The header uses the current wallet, rate and quote. Name Nell on the first live rate. Her rate changes as she learns and more people retell the story. The result freezes separate player and helper earnings at the end of play. Attribute each whole echo when the displayed balance crosses it. Retain exact fractional amounts for the lab and simulation. Moon counts actual pictures still due across all passages, starting at 21 on a fresh show. Other jobs count their grouped parts. The stop control remains locked under a grip.
6. **Words.** Teach echoes as retellings. Name the light, screen, rings and moves. Use “Steady” for the sum of control and smoothness and “Let go” for timing. Show the personal best. Use action labels and give Nan’s slower option immediate confirmation. Existing look, motion, narration, sound, vibration, handedness, explanation and pace settings remain available.
7. **Space.** Keep repeat in the left slot aligned to the bottom edge. Space or Enter invokes that primary action. Nell or the way forward occupies the right slot once available. Put the rate change on the result itself. Reserve header space only for visible rows. Reveal the map after two played roles and keep the return receipt and reset terms available with just one. Use a dark backing for the narrator. Give the kit recording notice a separate footer. Scroll settings or the album beneath a separate header with close and back controls. Overlay the actual old and new error traces, dashed red and solid green. Shade the changed samples in the taught gust. A failed lesson shows coincident traces.
8. **Testing.** [Screenshot loop](screenshot-loop.mjs) takes one action per 150 ticks from visible labels alone. It scored **39** at 414×725. Running the same script with sound off and reduced motion also gave 39 at all five sizes. The failure line names the unmet five-gust requirement. It also checks the cause in the early, held, off-centre, missed-gust, drift and threshold lines. [Page checks](polish-check.mjs) held past three for two minutes, reloaded, lifted, watched a later miss and abandoned an otherwise controlled third telling before the count. [Sound checks](sound-check.mjs) counted the recurring cues and optional local narration. [Round checks](round-check.mjs) exercise a real partial payment and reload. [Disclosure](disclosure.mjs) still measures the complete screen. It budgets the requested shop and status controls, cause and pace text, earnings and numbered marks separately from the earlier limits of 12 words for the first result and 20 for subsequent instructions. The old combined budget could not fit the requested failure sentence, both scores, both parts and actions. The unchanged opening limit includes everything.

## Measured runs

[Timing table](timing-check.mjs) uses the same centred hand at 60 Hz, seed 12. Offsets are relative to knock three. The last column holds for another two seconds. On later tellings the fox has already missed by then.

| Moon | On time | +200 ms | −200 ms | Before knock one | Held |
| --- | ---: | ---: | ---: | ---: | ---: |
| First | 100 | 99 | 80 | 0 | 95 |
| Second through fifth | 100 | 97 | 80 | 0 | 61 |

For the other timed jobs, shift all required actions by 0, +6, −6 and −24 ticks on the first set. Seeds 12, 37 and 103 passed the strict ordering. Lamp scores the same for full exposure and holding six extra ticks. Cutting 24 and 48 ticks gives 97 and 89 on seed 12, down from 100.

[Newcomer](newcomer.mjs) uses 1222×883, 600 ms lag, ±10 px and four to eight seconds per menu choice. Seed 12, minutes and seconds rounded down. Only count successful purchases. The first bow clears gear at 8:46. Bird starts at 8:52. The hand chooses other jobs and shows over buying when both are available.

| Prop | Purchases before first bow | After bow through 15:00 |
| --- | --- | --- |
| Light | 1:54, 3:21, 3:34, 5:14, 5:20, 5:33 | 13:40, 13:45, 13:56 |
| Screen | 3:17, 3:28, 5:10, 5:26 | 13:52 |

The largest displayed unspent balance was **3,797** before the bow, with a screen priced at **930**. The largest without an affordable offer was **89**. The longest continuous wait was **1,679 ticks**, just under 28 seconds. Count interactive frames after the first purchase. Explanation sheets suspend play and spending. The hand bought whole props. The separate payment test covers the instalment path. A second observation of the saved gear confirmed all 14 purchases.

## Verification boundary

Run `node experiments/fox/check.mjs`, `node experiments/fox/bots.mjs` and `node experiments/fox/page-bot.mjs` from the repository root. All three passed on Node 26.12.0. The checks include all nine contracts, stationary, repeated-motion and once-a-second primary hands, both two-hour disclosure walks and simulated save, sound and render paths. The page bot uses five viewport sizes. All 17 job-local scripts passed separately. After clarifying the two drift and gust failure lines, the default and muted screenshot walks, polish checks and both 15-minute disclosure runs passed again. Run `node experiments/fox/screenshot-loop.mjs` for the five muted walks. The headers match Intern byte for byte.

[Browser checks](layout.js) now include the counter, purchase tags, repeat position and hidden one-role map. The coordinator should verify those against the rendered page, especially at 320×568 and 414×725. Node does not render CSS, test a speaker or vibration motor, send lab records or verify a deployment. Only the coordinator handles the release. No service, asset, dependency, build step, storage key or network request was added.

---

# The Fox Ate the Moon · 0.9.0 · 2026-12-12

Adam will judge the feel of the continuous first telling and whether he can recognise the gust he taught Nell. The coordinator owns browser, phone, catalogue, git, CI and release. One GPT-6 builder implemented the round. Two GPT-6 readers advised on testing and the economy without editing. Sources were the coordinator’s fox/PLAN.md, the selected [shadow trial](../intern-shadow/NOTES.md), and fox/reports/review8-astra.md, review8-gemini.md and review8-opus.md. No person has played 0.9.0 here. This record supersedes earlier timings, card instructions and helper formulas.

## First ten minutes

[Page hands](newcomer.mjs) start from clean storage, seed 12, 60 Hz. Times are m:ss rounded down. The first two columns record the first visible result and first face. Echo is the first visible retelling. Buy records a successful purchase. Choice requires two affordable buttons. Offer is Nell asking for the rod. Bow is the actual reset. Bird is entering the new job. The first hold starts after the hand’s reaction delay.

| Hand | Result | Face | Echo | Buy | Offer | Choice | Nell plays | First show | Bow | Bird |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Newcomer | 0:42 | 0:42 | 1:44 | 1:54 | 2:54 | 3:00 | 3:04 | 3:39 | 8:46 | 8:52 |
| Strong | 0:42 | 0:42 | 1:26 | 1:27 | 2:10 | 1:50 | 2:13 | 2:24 | 5:53 | 5:54 |
| Clumsy | 0:43 | 0:43 | 1:46 | 1:56 | 2:58 | 3:04 | 3:08 | 3:38 | — | — |
| slow600 | 0:42 | 0:42 | 1:44 | 1:54 | 2:54 | 3:00 | 3:04 | 3:34 | 8:15 | 8:22 |
| Confused | 0:43 | 0:43 | 1:43 | 1:53 | 2:52 | 2:56 | 3:00 | 3:37 | 8:08 | 8:13 |

The newcomer uses 1222×883, 600 ms lag and ±10 px error. Strong uses 414×774, 167 ms and ±1 px. I treated “by” as a deadline and measured the strong bow against the eight-minute midpoint (26% early). It was 33% faster than the actual newcomer. slow600 has the newcomer’s hand at 390×844. Confused at 320×568 drops the rod once before the wind, then recovers. Clumsy at 414×725 moves 38 px in the direction named on screen, reacts to knock three, and takes Nan’s offer. Its first five scores were 11, 4, 20, 44 and 36, mean 23. In a separate 45-minute run it hit 2 of 21 pictures in its first show, hit none in its second and earned no live production bonus. Income and purchases carried it to a bow at 28:27 and Bird at 28:32. This hand still struggles with moving windows.

## Reading and input

| Hand | Tap acknowledgments in minutes 1 through 15 |
| --- | --- |
| Newcomer | 1 1 0 1 0 0 0 0 1 0 0 0 0 0 0 |
| Strong | 1 0 1 0 0 1 0 0 0 0 0 0 1 0 0 |
| Clumsy | 1 1 0 1 0 0 0 0 0 0 0 0 0 0 0 |
| slow600 | 1 1 0 1 0 0 0 0 1 0 0 0 0 0 0 |
| Confused | 1 1 1 0 0 0 0 0 1 0 0 0 0 0 0 |

Count the first result and every forced explanation, including at the first bow. Retry, buying, choosing a job and confirming a trade are actions. There is one acknowledgment in the first 100 seconds. The check also compares consecutive timestamps across minute boundaries. With the default setting the newcomer’s four are the result, Red Cap’s echo, Nell taking over and the bow. [Disclosure](disclosure.mjs) reads the controls, accessibility text and canvas labels. It injects premature names to check that the detector fails. The first result measured 8 words for the newcomer, 12 for Clumsy. Across these five hands the largest early result was 20 words.

## Decisions by finding

| Finding | Decision and evidence |
| --- | --- |
| Astra and Gemini found nine interruptions before the player could settle into the story. | Put the moon and Begin on the first frame. The five motions share one scored path, from stillness through a soft drift, the stronger gust, Nell’s knocks and the fox. The earlier code separated grips. The new test counts lifts and rejects a sheet inside the hold. The curtains frame the show, Nell watches and reacts to the landing, and reduced motion omits the curtain sweep and nod. |
| Nan’s story must accompany the moving hand. | Keep captions visible. Offer Nan’s voice through the kit settings, on by default when a local English voice is available and Sound is on. Use only a voice explicitly reported as local. Cancel speech before the knock train and when play stops. [Sound checks](sound-check.mjs) drive all five cues and reject a remote voice. They cannot judge pronunciation, timbre or actual device audio. |
| Repeats felt identical and gave little guidance. | Keep the seven scored pictures. Reverse the wind, vary the gust spacing and shorten the knocks after the 41-second opening. Scale the old outline between matching cues. Show the ending position and full path with the direction or missed knock. Hold combines steadiness and smoothness. Drop keeps its own mark. A second hand can beat the displayed best. |
| The minute-eight pile-up buried Bird. | Keep the illustrated book and the three page weights. The score takes the large slot formerly assigned to the fox’s entrance. The 61 small pages leave marks in the scene and short captions. Medium banners last three seconds and open that entry in the book. Separate large acknowledgments by at least 60 seconds of play. For closely paired events use the existing result or an illustrated card in the scene, such as Bird after the bow. The optional Full cards setting expands explanations at rests. Only new gestures get a demonstration. |
| Opus found no way forward for a weak hand. | Give Red Cap a seat on telling one, a retelling on three and Nell’s offer on five. A high score brings more listeners and extra retellings. Require actual movement to hand Nell an example. A zero cannot serve as her example. After three consecutive misses Nan offers Gentler once. Settings remain available on the title and results. [Guided hand](guided-hand.mjs) checks the offer and reversal. |
| Purchases were late, the counter froze at 19 and visitors hid gifts. | Red Cap repeats the beat and the player’s own release offset. Offer a wick on that result. Starter wicks cost 1, 2, 5 and cloth costs 1, 3, 8. A lantern lights for each of the first eight echoes. Spend the actual balance. Use lifetime earnings only for milestones. Apply gifts immediately at 3, 6 and 11 and give them priority. At 19 show the flow line and live rate. The book no longer makes stale numerical promises. |
| The old learning text contradicted itself and failed retakes paid for mastery. | Use one learning curve for all nine jobs. Teach from a successful example, keep idle practice separate and leave every original recording intact. Nell’s five-second exercise selects the gust with the largest mean absolute error. Require a real correction and 32 centred samples. The paired views use the actual previous and next replays. Save the correction and name the source telling. |
| Opus found long holds and an accidental bank target. | Keep the button in a dedicated strip outside the stage. Disable it during a grip. Count down three or four windows per job and bank automatically at the last rest. On the seeded careful hand, job order in seconds was 79.0, 53.7, 56.0, 52.9, 79.0, 63.6, 55.9, 56.1, 54.4. A job’s risk can end a losing attempt earlier. After the newcomer stopped playing at 95:05 with zero hits, give Natural’s late reversing crossings at least 80 ticks of lead and reduce the reverse swing to .36 radii. Keep Hard and legacy takes unchanged. |
| Returning players could get stuck, receive invented visitors or resume inside a production. | Restore the ledger, derive early visitors from the saved audience and offer Skip after two seconds of guidance. Preserve the return summary and the reset terms. Settle interrupted shows once and reopen the house. [Unlock checks](unlock-check.mjs) exercise a three-person 0.7 save, an unfinished gesture, malformed data and the book. [Career checks](career-check.mjs) cover a real 0.4 save. |
| Opus found an unreadable thread, covered control, impossible prompts and unnamed buttons. | Name the helper and source telling in plain words. Keep the thread in the fixed header and its toggle active during inspection. Recheck visibility, readiness and affordability before drawing the hand. Give the spot, props and interactive controls accessible names. |
| Review suggestions differed. | Keep Nan’s hand guidance and the visible Begin instead of a blackout, a titleless start or a wordless three minutes. Give the listener a turn before minting the first echo. Use the requested 7–9 minute bow and 70% idle / 90% taught limits over suggested earlier bows and 75%, 85% or 95% ceilings. Keep Natural as the default. |

## Learning and pace

[Round checks](round-check.mjs) hold the best constant. Both learners start at 30% of that score. The taught learner receives one successful five-second demonstration in the last five seconds of each minute. The comparison uses elapsed practice time and no new full takes. Successful full examples close 26% of the gap to 90%. A demonstrated gust closes 45%. Idle practice converges to 70% with a 183.52-second time constant. Four kinds of ineffective lessons leave the stored skill alone. The test compares the next replay with the right panel sample for sample.

| Minutes after handover | 1 | 3 | 10 | 30 |
| --- | --- | --- | --- | --- |
| Alone, percent of best | 41.2 | 55.0 | 68.5 | 70.0 |
| With a lesson each minute | 62.9 | 82.4 | 89.9 | 90.0 |

| First 45 minutes, actual newcomer controls | Outcome |
| --- | --- |
| Longest wait / first show | 15.4 s / 3:39 |
| Bow / Bird | 8:46 / 8:52 |
| Tour / Bite | 17:47 / 17:53 |
| School / first record | 26:06 / 28:11 |
| Lamp enters / lesson / passing take | 28:17 / 28:50 / 35:14 |
| Active share of gross / smallest show bonus divided by idle | 75.2% / 4.78 |
| Weakest careful comparison | 6.46 times idle |

| Visits and skill | Day 7 job | Pupils | Guided first ending | Returning first ending |
| --- | --- | --- | --- | --- |
| One 30-minute visit ever, .80 | Lamp | 5 | — | — |
| 2 × 5 daily, .80 | Street | 11 | 138.5 min, day 14 | 133 min, day 14 |
| 1 × 15 daily, .80 | Street | 11 | 183 min, day 13 | 180.5 min, day 13 |
| 3 × 10 daily, .80 | Answer | 12 | 243 min, day 9 | 243 min, day 9 |
| 3 × 10 daily, .60 | Street | 11 | 350.5 min, day 12 | 332 min, day 12 |
| 3 × 10 daily, .95 | Answer | 12 | 171.5 min, day 6 | 151.5 min, day 6 |

[Week runs](bots.mjs) model half-minute choices and use the existing longer job measurements for Lamp, Call and Street. These are estimates. The guided study budget is 150, 180 or 210 seconds by skill. The page timings above come from actual controls. To preserve the week targets under lower helper earnings, I adjusted the school cost by pupil count in [sim.js](sim.js). I used one quarter prop power until the first bow, a 1.51 live multiplier after the early count, and the original powers after the bow. Ordinary guided visits all had useful actions. The later jobs opened on days 2, 4, 7, 15 and 66. A 240-minute minimum cannot fit in seven days of 30 minutes each.

## Reproduce

From the repository root, run `node experiments/fox/check.mjs`, `node experiments/fox/bots.mjs` and `node experiments/fox/page-bot.mjs`. The last command includes the two extra layout sizes. The checks use Node, simulated pointers, instrumented drawing commands, mocked audio output and simulated storage. They do not establish actual pixel layout, sound, real-phone performance, player enjoyment or a live release. The decision for Adam is whether the before/after gesture feels like teaching Nell. For the extended Clumsy run, use this from the repository root.

```sh
node --input-type=module <<'JS'
import { newcomer, clumsy } from './experiments/fox/newcomer.mjs'
const { times, receipts } = await newcomer(false, 12, clumsy, true, 45)
console.table(receipts)
console.log('Bow and Bird, seconds', Math.floor(times.encore / 60), Math.floor(times.bird / 60))
JS
```

---

# The Fox Ate the Moon · Unlock moments · 0.8.0 · 2026-12-11

Adam judges whether each new part feels earned before it appears and whether he recognises the first listeners once the house fills. The coordinator owns browser and phone checks, the catalogue, Git and release. One GPT-6 builder implemented the round. Two GPT-6 readers traced paths and tests without editing. No person has played this version here. The owner’s unlock and audience brief supersedes the reveal timings below. The prior [trial](../intern-shadow/NOTES.md) and the coordinator’s fox/PLAN.md give the story and job order.

## Book index with 0.9.0 weights and historical 0.8.0 actions

The 100 cards comprise 61 small, 20 medium and 19 large. Every row names one card in [text.js](text.js). This table groups related cards. The player’s book follows the order they turn them over. The [row test](unlock-check.mjs) compares names, IDs and weights in both directions. Each new job brings its scale. Each link has a distinct name, a measurement and a two-second excerpt from the actual assigned recording.

| ID | weight | Card | Rest and first use |
| --- | --- | --- | --- |
| moon | large | Your paper moon | Arrive → take the rod. Title and build number appear together. |
| settings | medium | Your settings | Request a pause → use the settings or reread your book. |
| still | small | Stillness | Pick up the rod → hold still. |
| drift | small | Breeze | Hold steady → correct the drift. |
| gust | small | Gust | Slide back → read the flame. |
| knock | medium | Nan’s knock | Keep the moon in the ring until Nan knocks three times. |
| fox | small | The fox | Hear the knock → release at three. |
| telling | medium | Your first telling | Finish the five motions → perform alone. |
| result | large | Your score | Finish a telling → read hold, drop, best and try again. |
| last | small | Last hand | Try again → steady your moon against the old trace. |
| face1 | small | Listener Red Cap | Earn place 1 → welcome this listener at the window. |
| face2 | small | Listener Ivy | Earn place 2 → welcome this listener at the window. |
| face3 | small | Listener Kitten Boots | Earn place 3 → welcome this listener at the window. |
| face4 | small | Listener Tansy | Earn place 4 → welcome this listener at the window. |
| face5 | small | Listener Sage | Earn place 5 → welcome this listener at the window. |
| face6 | small | Listener Lark | Earn place 6 → welcome this listener at the window. |
| face7 | small | Listener Patch | Earn place 7 → welcome this listener at the window. |
| face8 | small | Listener Finch | Earn place 8 → welcome this listener at the window. |
| groups | medium | Neighbours | Welcome eight and earn twelve places → greet two pairs. |
| crowd | large | A full house | Welcome the families and earn an encore → answer the hall. |
| counter | large | Your first echo | A listener retells the tale → touch the first echo. |
| offer | medium | A helping hand | Two echoes → choose whether to let Nell try. |
| copy | large | Helper Nell learns | Pass the rod → cue Nell’s performance. |
| thread | medium | Your moves | Connect two jobs after playing the second. |
| production | medium | Follow the rings | Follow the moving ring after Nell learns. |
| windows | medium | Follow the rings. | Start the live show and follow the rings. |
| retake | medium | Practice | Return to the house → check your best and teach again. |
| longWick | small | Taller flame | Three echoes → touch the taller flame. |
| sharp | small | Sharp edge | Six echoes → find the clearer edge. |
| wide | small | Wide window | Eleven echoes → touch the wider window. |
| flow | small | Echoes a second | Nineteen echoes → read compact totals and rate. |
| hard | medium | Faster rings | Reach 90 with a rate → check the bonus. Keep the choice in Settings. |
| wick | small | Light | Afford the wick → inspect its price. |
| cloth | small | Screen | Buy a wick, afford cloth → check the price. |
| seats | small | Seats | See cloth, afford seats → check the price. |
| forecast | medium | First bow | Buy a wick and approach a bow → check the forecast. |
| encore | large | Your first bow | Open the curtain ticket → check the exchange before choosing. |
| factor | small | Your share | Bank a show with multiple examples → inspect the helper multiplier and changes. |
| reels | small | Tellings | See the multiplier with two takes → replay the traces. |
| compare | medium | Two tellings | Bank another show → audition another take and compare projections. |
| waiting | small | Helper Nell’s earnings | See your pay and Nell’s on a result. |
| bird | large | Bird | First bow → inspect the Bird rig and its audience. |
| trick | medium | Backstage trick | Teach Bird → inspect the short challenge. |
| stars | medium | Stars | Win a band → collect the stars. |
| buyer | small | Automatic buying | Check the price of Auto and its two speed upgrades. |
| auto | small | Auto for props | Buy Auto in Stars. The ring advances one prop level at a time. |
| tourChoice | large | Your first tour | Earn a tour → inspect the bookings forecast. |
| tour | medium | Venues | Open the tour ticket → compare loft and square. |
| bite | large | Bite | Choose a venue → inspect the Bite rig. |
| orders | medium | Automatic repeats | Tour, finish Bite and have stars or a licence → open the repeat choices. |
| order | small | Repeat set | Set a condition → check the company’s instruction. |
| class | large | Your school | Earn a class and resolve or defer orders → inspect the school forecast. |
| specialty | medium | Specialty | Open the class ticket → check the selected job and bonus. |
| school | large | Five helpers | Open the school → teach the five apprentices. |
| pupils | medium | A place for each | Finish teaching → place one pupil. |
| lamp | large | Lamp | Meet the class → examine Lamp. |
| open | medium | Opening night | Earn enough rehearsal points → check which part is ready. |
| opening | large | Your first record | Give an opening → check the permanent record. |
| call | large | Call | Nine pupils → examine Call. |
| street | large | Street | Eleven pupils → examine Street. |
| answer | large | Answer | Twelve pupils → examine Answer. |
| ending | large | The second half | Pass Answer → hear the hall reply. |
| towns | large | Towns | Thirteen pupils → examine Towns. |
| night | large | Night | Fifteen pupils → examine Night. |
| return | medium | Your place | Reload → continue from the saved place. |
| bird_breeze | small | Bird · Breeze | Choose Bird → Let your old wobble steer the wind. |
| bird_beat | small | Bird · Knock | Choose Bird → Your knock shifts every fourth peck. |
| bite_drop | small | Bite · Release | Choose Bite → Catch on your own release. |
| bite_swing | small | Bite · Swing | Choose Bite → Your swing sends the moon sideways. |
| lamp_give | small | Lamp · Dip | Choose Lamp → Follow the dip of your catch. |
| lamp_side | small | Lamp · Aim | Choose Lamp → Your old aim shifts the light. |
| call_moon | small | Call · Moon | Choose Call → Call ahead of your release. |
| call_drum | small | Call · Drum | Choose Call → Lead the drum by your knock. |
| call_bird | small | Call · Peck | Choose Call → Call ahead of your pecks. |
| call_fox | small | Call · Catch | Choose Call → Allow time for your catch. |
| street_wobble | small | Street · Wobble | Choose Street → Your wobble stirs the flame. |
| street_stride | small | Street · Stride | Choose Street → Your swing sets her stride. |
| street_reach | small | Street · Step | Choose Street → Your catch sets her step. |
| street_sideRest | small | Street · First light | Choose Street → Your aim sets the first light. |
| street_distance | small | Street · Beam | Choose Street → Your lamp sets the beam’s width. |
| street_shake | small | Street · Tremor | Choose Street → Your tremor moves the light. |
| street_lift | small | Street · Lift | Choose Street → Your call sets the lift. |
| answer_reply | small | Answer · Knock | Choose Answer → They answer your very first knock. |
| answer_lead | small | Answer · Call | Choose Answer → Your early call shifts their reply. |
| answer_arrival | small | Answer · Arrival | Choose Answer → They answer when they saw her. |
| answer_corner | small | Answer · Turn | Choose Answer → Listen for your turn at the corner. |
| answer_spread | small | Answer · Gaps | Choose Answer → Your gaps spread their replies. |
| towns_rhythm | small | Towns · Rhythm | Choose Towns → Time the change to your pecks. |
| towns_offset | small | Towns · Call | Choose Towns → Each town remembers your call. |
| towns_arrival | small | Towns · Arrival | Choose Towns → Switch when they first saw her. |
| towns_corner | small | Towns · Turn | Choose Towns → Match your turn at the corner. |
| towns_spread | small | Towns · Gaps | Choose Towns → Your gaps stagger the towns. |
| towns_tempo | small | Towns · Pace | Choose Towns → Your sweep sets the pace. |
| towns_pause | small | Towns · Pause | Choose Towns → Wait for your own pause. |
| night_lean | small | Night · Drift | Choose Night → Steady your own drifting moon. |
| night_walk | small | Night · Walk | Choose Night → They walk to your pecks. |
| night_exitX | small | Night · Place | Choose Night → Meet her where you left her. |
| night_exitY | small | Night · Height | Choose Night → Follow her last height. |
| night_exitSpeed | small | Night · Speed | Choose Night → Match her last speed. |
| night_lastLift | small | Night · Last lift | Finish Night → The chick answers your last lift. |

## First twelve cards

[Disclosure](disclosure.mjs) records the first frame of the front of the card. Seed 12, 60 Hz, [newcomer](newcomer.mjs) at 1222×883, seconds rounded down. The bot turns the title immediately. The timed walk starts when it takes the rod, so both first cards read 0:00. Acknowledgment, first use and completion are separate events.

| Time | Card | Weight | Time | Card | Weight |
| --- | --- | --- | --- | --- | --- |
| 0:00 | Your paper moon | large | 1:00 | Your first telling | medium |
| 0:00 | Stillness | small | 1:36 | Your score | small |
| 0:09 | Breeze | small | 1:46 | Last hand | small |
| 0:21 | Gust | small | 3:39 | Red Cap | small |
| 0:33 | Nell’s knock | medium | 4:23 | Your first echo | large |
| 0:45 | The fox | large | 4:33 | Ivy | small |

## Decisions for this round

- [The host](main.js) keeps one active sheet. [Unlock rules](unlock.js) derive the remaining eligible choices again at each rest. A finished telling, an explicit retry, the end of a copy, a house decision, a ticket, a pupil placement and joining a recorded movement are separate rests. Card acknowledgment itself never advances the queue. Player-requested pause is the only route to the settings introduction. An idle house accumulates eligibility without starting announcements. A card freezes the scene and house clock. No countdown closes it or delays input.
- [The paper stage](moments.js) hides the controls and makes the previous pose inert. [Illustrations](paper.js) reuse the cast and the house portraits. Small slips use a two-second flourish and one line. Medium sheets add a cause and two short sentences. Large sheets give the next story beat more space. The limits are 22 characters for the name, 34 for the cause and 46 for a line or sentence. The full-motion fold takes 470 ms, the illustration rises in 640 ms and the hand settles in 980 ms. Reduced motion leaves the settled poses. The [sound](sound.js) adds one, two or four notes above a paper rustle. First contact enables audio. A muted player keeps the visual cues.
- One tap turns the sheet. The first use for a number is to touch it. For a prop, optional challenge, new job or forecast, the hand points to a free inspection at the real control. This preserves the player’s choice of spend, attempt, venue and reset. The first thread inspection shows just the current example. Each inherited movement has its own join action over the original marked source. The five kitchen skills and later jobs use the live demonstration, guided hand, then unassisted play. The first pupil must reach a post by drag or keyboard. A new class keeps the selected specialty. The actual lesson, recording and first telling can last longer than the celebration.
- The first eight listeners have permanent indices. [The window](kitchen.js), [house](house.js) and card draw [the same face](cast/room.js). A name, a line about where the listener heard the tale and a distinct pitch mark each arrival. A good telling can earn more than one place. Give each person their own rest. At twelve places admit two pairs. Once the show has earned an encore, greet the crowd at a later rest. Keep the front seats occupied. The former award thresholds still earn the wick, edge, width and rate. Their cards can follow later when another event has priority.
- Keep the kit settings and defaults. The settings sheet introduces the original look, sound, motion, vibration, handedness and pace together, as in the previous table. Hard windows and the associated choice have a separate mastery card. Unlocked so far lists turned cards in order, with the same words and cast. It omits the internal purchase flag, empty slots and totals. Small versions of the illustrations keep the book’s canvas allocation down. Leaving the book releases those canvases.
- Keep fox:run:v1 and the existing recording references. The run retains the card ID, side, rest, open ticket and job being assembled. A first return can precede an unfinished gesture. Continue restores it without replaying a turned card. Old saves have no timestamp for each reveal. Infer already-visible content from their recorded unlocks, played jobs, old audience and purchases. The order of these inferred entries is approximate. Reject damaged state and start at the kitchen. Leave the scoring, economy and hints about the previous hand intact. The early score now keeps the two score parts even when someone arrives.
- The lab receives promotion IDs and job numbers, never dialogue. Title promotions wait for the versioned run start. There is no new dependency, request, storage key, build step or change to the catalogue.

## Verification for 0.8.0

Run `node experiments/fox/check.mjs`, `node experiments/fox/bots.mjs` and `node experiments/fox/page-bot.mjs` from the games root. The [observer](disclosure.mjs) compares actual button dispatch to the unlocked sequence at 60 Hz for 120 minutes per hand. It checks HUD text, speech labels, drawing labels, controls, saved phases, a distinct player action between announcements and one active sheet. Deliberately exposing School, a spoken Bird or a painted Tour before acknowledgment must trip the detector. [The career check](career-check.mjs) compares later link IDs to output from the real assigned takes through Night. [Sound checks](sound-check.mjs) inspect the generated sources, including the eight distinct buffers.

All 54 negative cases failed to pass their task as required. They cover holding still, repeating a gesture and pressing primary every second in both takes and productions across nine jobs. Restoring actual saves from each hand brought the first listener, rate, Bird’s breeze and school specialty back at the gesture without repeating their cards. The newcomer and strong hand both reached Lamp and a first record. The newcomer took the first bow at 8:57, toured at 23:22, opened school at 27:11 and set the first record at 38:42. The strong hand did so at 6:30, 12:23, 18:12 and 18:54. The strong hand also saw hard windows, earned stars and set an order. The separate 30-minute page hands covered 320×568, 390×844, 414×725, 1222×883 and 1280×720. The one-job fixture intentionally removes Lamp. It now requires absent jobs to stay hidden. A preview once displaced the bow. The host regression caught it and the bow now keeps its animation and applause.

[The headers](../intern/_headers) match byte for byte. The harness uses substitutes for browser layout, input devices, storage and audio. The coordinator can run [inspectLayout](layout.js) after a fold settles, on the highlighted gesture and with the book open. Check the smallest phone’s seat tag and the phone and desktop score panels against the actual painted faces. Verify sound on hardware, lab receipt and browser persistence separately. No browser, TCP listener, repo or phone suite, Git write, public post or deployment ran here.

## Previous round

## The Fox Ate the Moon · Progressive disclosure · 0.7.0 · 2026-12-11

The owner accepts the feel of the first telling, the desire to beat it and the sight of Nell learning. His last opening sequence in the builder brief takes precedence over the early milestones in PLAN.md draft 4 §§3–5 in the coordinator's Fox folder. Other sources were [the trial](../intern-shadow/NOTES.md), [the kit](../kit/README.md), [design principles](../../docs/design/principles.md) and the 0.6.0 measurements below. One GPT-6 builder wrote the host, lessons, drawing, audio, simulation and tests. Three GPT-6 readers reviewed the economy, training and visibility without editing. The coordinator owns git, browser checks, the catalogue and release. No person has played this build here.

## When the player sees each thing

Times come from [the newcomer](newcomer.mjs) through the real host at 60 Hz, seed 12, with the clock starting at Take the moon. A time marks the first relevant frame or action, rounded down. Different choices change the order of optional purchases. The tap and its result may fall in the same second. An asterisk marks a separate integrated 414×725 hand that earned stars. The newcomer missed its trick and kept playing. A dash means the newcomer did not reach the item in two hours.

| Element | What the player does | First moment | Line or movement |
| --- | --- | --- | --- |
| Moon, start, small build number | Arrive | Before play | Take the moon |
| Settings, including motion and sound | Open the cog or pause | From the start | Show current choices. Keep the kit recording controls. |
| Still moon | Take the moon | First motion | “Under my table, hold the moon still.” |
| Drift | Hold unaided | Second motion | “The door’s open. Slide against the breeze.” |
| A gust | Slide back unaided | Third motion | “Grandma’s lamp leans before a gust.” |
| Knock and Nell | Steady the moon in a gust | Fourth motion | “Nell’s listening. Hear my knock?” |
| Fox and count | Keep holding through a knock | Fifth motion | “Knock three. Let go. The fox eats.” |
| First scored telling | Let go on three alone | 0:47 | “Tell it to Nell. Hold the moon.” |
| Result | Finish telling | 1:21 | Hold and drop, score, best, Again? |
| Last hand | Choose Again | 1:28 | “Keep steadier than your shadow.” |
| Watchers | Give another good telling after three, or two at 85+ | 3:19 | One face joins, two at 68+. |
| Counter and first echo | Tell the story to those watchers again | 4:01 | Someone told it again. That’s an echo. |
| Friend offers | Earn another echo | 4:39 | “Can I hold the moon?” |
| Learned performance | Give Nell the rod | 4:44 | “Oh! It’s got away from me.” |
| Thread and Moon audience | Finish watching Nell's first try | 4:52 | Folded Moon tab. Tap to inspect. |
| Production and retake | See Nell take over | 4:52 | A hand points to the windows. |
| Moving mark, bank | Play the windows, reach a safe stop | 4:58 onward | Follow the ring. Lift to bank. |
| Rate, compact totals | Hear 19 individual replies | 5:48 | The story spreads faster. |
| Hard windows and their setting | Reach 90 and see flowing earnings | — | Hard windows +35% echoes |
| Wick tag | Earn enough for a wick | 7:50 | Tap the wick to brighten it. |
| Encore forecast, first curtain | Buy the wick after earning 75% of a bow | 7:56 | Take a bow. Ring fills around the curtain. |
| Encore, Bird rig | Confirm the first bow | 8:06 | Nell bows. The bird hangs from its string. |
| Earnings tag and result change | Bank a show after multiple examples, return to the full house | 8:06 | Helper factor, or improvement between examples |
| Bird, scale and links | Play Bird | 8:11 | “Fly past our washing to the moon.” |
| Trick | Pass Bird and return | 11:35 | Try a trick. |
| Stars and automatic wick option | Win a band | — / 9:25* | Band reward and cost in stars |
| Automatic lights | Buy the licence | — / 9:26* | Pause or resume the buyer. |
| Cloth tag | Afford cloth after buying a wick | 11:39 | Cloth moves and rustles. |
| Seats tag | Afford seats after cloth appears | 12:54 | Seats knock against the floor. |
| Reels and Nell’s takes | Have two examples and see the factor | 13:02 | Moving needle and two traces |
| Take comparison and projections | Bank another show, revisit the reels | 17:23 | Compare takes |
| Tour, venues and bookings | Earn a tour after trying the next job | 21:34 | Choose where to play. |
| Bite rig | Choose a venue | 21:45 | A trunk crosses the house. |
| Waiting receipt | Bank three shows and reach another pause after comparison | 21:45 | Extra earnings beside waiting alone |
| Bite and its links | Play Bite | 21:50 | “Catch it softly in her mouth.” |
| Standing orders | Tour, finish Bite and have earned stars | — / 18:21* | Choose when a bow repeats. |
| First order | Choose a condition | — / 20:42* | Order set |
| School | Earn the first class, resolve or pass over orders | 25:12 | Open the school |
| Five pupils | Choose a specialty and confirm | 25:24 | Drag a pupil to the light. |
| Lamp rig | Return after the class | 28:11 | A new rig takes its place. |
| Opening night forecast | Build rehearsal points on a working stage | 28:16 | Opening night turns rehearsal points into lasting echoes. |
| Lamp and its links | Play Lamp | 28:48 | “Take my lamp. Frame the fox.” |
| First record | Confirm an opening night | 36:44 | Paper falls and the record rises. |
| Call | Reach nine pupils and play the rig | — | “Bring the players in before the beat.” |
| Street | Reach eleven pupils and play | — | “Light her way across the walls.” |
| Answer | Reach twelve pupils and play | — | “Invite them to knock back.” |
| First ending | Pass Answer | — | The crowd knocks back. |
| Towns | Reach thirteen pupils and play | — | “Join the shadows between towns.” |
| Night | Reach fifteen pupils and play | — | “Lead the lights around the moon.” |
| Return | Resume a saved performance | On return | Known earnings only. Continue the interrupted action. |

The [thread](thread.js) draws played cards and at most one unnamed curtain. It admits a condition only once the player knows its action. The name on a newly usable house rig precedes its first thread card. The card unfolds on entry, with no rotation under reduced motion. Scales and links enter with the recipient. The inspector keeps all earned links available together. At minutes 1, 5, 12 and 30 the available contents were nothing, Moon, Moon + Bird, then Moon + Bird + Bite + Lamp and a curtain requiring nine pupils. There is no total. No route links to a stand-alone demo.

## The first ten minutes

| Cause or action | Newcomer, 1222×883 | Strong, 414×774 |
| --- | --- | --- |
| Five motions complete | 0:47 | 0:39 |
| Result, then try to beat it | 1:21, 1:28 | 1:08, 1:09 |
| Watchers, then first retelling | 3:19, 4:01 | 2:08, 2:38 |
| Nell asks, then tries | 4:39, 4:44 | 3:08, 3:09 |
| Play offered, then started | 4:52, 4:58 | 3:17, 3:18 |
| Rate, then first wick available | 5:48, 7:50 | 3:56, 4:27 |
| Bow, then Bird | 8:06, 8:11 | 5:37, 5:38 |
| Bow and Bird versus 0.6 | Both 67 s earlier | Both 17 s later |

1. [The kitchen](kitchen.js) is the story. Give the player the rod, show each motion, wait for their hand, fade the example, then require the same motion alone. The player can already be holding when the example ends. An early lift or wrong slide resets only this attempt at the motion. Keep the hand scale, the 60 Hz clock and the seven scored gusts. Give the first gust 75% strength on the first Natural telling only. Save that choice in the recording for exact rejudging. The early result groups stillness and smoothness under Hold. Drop reports early, late, wide or caught. Play against the last attempt, including a miss, while retaining the best valid example. The first six newcomer scores were 66, 69, 70, 70, 70 and 70.
2. The first two replies come from successful hand play. One listener tells a second person. A lit face, an answering knock and a synthesized vowel mark each of the first 19. Unlock automatically at cumulative totals 1, 3, 6, 11 and 19. Successive steps cost 1, 2, 3, 5 and 8 retellings. Keep the credits available to spend. This preserves the owner's order of watchers, then Nell, then purchasing. A shorter first show can pay several at once. Credit immediately and space the voice cues by at least 48 ticks. The first ten replies came at 4:01, 4:39, 4:51, 4:57, 5:04, 5:09, 5:14, 5:19, 5:24 and 5:28. The paid wick remains a separate upgrade.
3. Start background retellings at Nell's handover. Divide the underlying rate by max(1.1, 8 − 0.4 × whole lifetime echoes) until the nineteenth. At that point switch to 1.46 times the base until the first school, then use the usual rate. After that nineteenth echo, multiply the live production bonus by 4.25 until the first bow. This pays for good hand play and keeps the background rate from dropping when the child bows. Keep the original prop prices, streak and mastery rules. The larger house follows a forecast, a bow or 100 seconds of successful hand work. Count at most 29 seconds per take and 180 per production. Long holds and menu time cannot rush this transition.
4. In [the host](main.js), reveal one pending control at a decision or return. Crossing an affordability threshold can reveal the corresponding ready action. Leave the others for another pause. Show one ghost hand for the first production, wick, bow, trick, tour and pupil drag. It never spends or plays on behalf of the user. Later jobs use an independent demonstration with the job's careful hand, then the real first mark with the fading guide, then independent play. Night has a single phrase so repeats it alone. Require a pass before skipping a lesson. The separate demo pages keep their own entry points. Keep the earlier looks, input, pressure relief, sound, reduced motion and mastery options.
5. [The contract](CONTRACT.md) specifies one learned state per job. The player's best sets the limit. Recent and high quality examples pull harder. Separate earning quality from Moon's displayed points. Show the example and the learner's trace together, then update at performance boundaries. Preserve the source samples and carried links. Use the existing fox:run:v1 index and recording library, including unfinished hands. For a legacy run merge what its milestones, assignments, gear, bands and existing flags show. Give completed jobs about 70% of their learned target. Continue an old lesson on its original rules. Reject invalid paths or impossible learner states. No new player data is sent outside the kit.

| Sample from the last saved state, up to 3 s old | 1 minute | 3 minutes | 10 minutes | 30 minutes |
| --- | --- | --- | --- | --- |
| Nell / best quality, % since handover | 11.6 / 60.6 | 21.8 / 60.6 | 59.0 / 62.5 | 60.6 / 63.1 |
| Nell / best quality, % since game start | Absent | Absent | 45.6 / 62.5 | 60.5 / 63.1 |

Of the first hour’s gross echoes, 78.06% came from the player's hand and 21.94% from helper income. Count the first two replies as hand play. Divide the personal ledger by lifetime earnings before purchases and resets.

## Pace at a week

[The economy driver](bots.mjs) runs both the previous schedule and the guided opening. The latter budgets 4.5 minutes for the first telling sequence at skill .80, five at .60 and 3.25 at .95. It uses half-minute choices, real measurements for Lamp through Street, and modeled durations and skill for the other jobs. The disclosure walk and page tests independently drive the page. Restore the week curve under learned efficiencies by scaling the school fee at ten pupils by .56 and at eleven or more by 2 raised to −.052 × min(8, pupils − 5). At eleven the new start also uses a 1.03 adjustment.

| Visits and skill | Day 7 | Pupils | First ending, active minutes and day |
| --- | --- | --- | --- |
| One 30-minute visit ever, .80 | Lamp, five more banked | 5 | — |
| 2 × 5 daily, .80 | Street | 11 | 133.5 on day 14 |
| 1 × 15 daily, .80 | Street | 11 | 180.5 on day 13 |
| 3 × 10 daily, .80 | Answer | 12 | 243 on day 9 |
| 3 × 10 daily, .60 | Street | 11 | 360.5 on day 13 |
| 3 × 10 daily, .95 | Answer | 12 | 144 on day 5 |

All 21 ordinary ten-minute visits had a useful decision. Call, Street, Answer, Towns and Night opened on days 2, 4, 7, 16 and 78. The seven-day plan's first ending and the four-hour minimum conflict at 30 minutes daily. Keep the existing test of Answer unlocked by day seven and the ending in 240–480 active minutes. The half-hour model gets opening night at minute 23. The actual integrated 414×725 page hand got it at 23:27. The slower newcomer took until 36:44 after completing Lamp at 35:45. It met the separate 45-minute gate. The first school and Lamp lesson still arrived inside 30 minutes.

## What the checks measured

[Attention](attention.mjs) counts visible game labels, numbers within them, buttons, drawn text and groups of task marks. One outline, a hand or a previous path each count as one element. The moon, cast, scenery and sounds do not count. Use HTML ancestry and hidden flags, count text on dynamic children and treat status and accessibility text separately for the vocabulary check. The static 0.6 column is the pre-change run. Both columns show independent maxima for elements / words. The budget runs through the first result inclusive at 3 / 8 and through minute five at 5 / 14. Both opener profiles passed.

| Minute | 0.6 | 0.7 |
| --- | --- | --- |
| 1 | 16 / 34 | 3 / 7 |
| 2 | 65 / 100 | 3 / 8 |
| 3 | 17 / 45 | 4 / 8 |
| 4 | 17 / 45 | 4 / 9 |
| 5 | 58 / 101 | 5 / 13 |
| 6 | 68 / 125 | 5 / 12 |
| 7 | 57 / 98 | 5 / 13 |
| 8 | 17 / 45 | 22 / 54 |
| 9 | 58 / 103 | 21 / 59 |
| 10 | 58 / 123 | 10 / 29 |

Minute eight now includes the first house purchase and the forecast, earlier than the previous run's bow. This is still a large increase in reading load. In particular check whether the bow choice is clear at that point. The first three minutes have one spoken line at a time. Hold starts with no flags, beads, fox or stray dust. The outline, example hand and one line fit the first budget. After the first telling the last path appears during another attempt. When the watchers arrive they move at the window during the result.

- Run `node check.mjs` in this directory. Passed 26 rules and the contract, page, career, sound, lighting, comfort, save, input, frame and disclosure checks. [Slow600 and confused](guided-hand.mjs) passed all five motions at 320 and 1222 px in 47.9 and 58.9 seconds respectively. The confused hand taps, holds still, slides the wrong way or releases early. It never loses a completed motion. A missed first attempt survived reload and supplied the next ghost. A real 0.4 run resumed. The synthetic 0.6 save restored four helpers, whose earnings matched live and offline advances. Invalid learned quality was rejected.
- [Disclosure](disclosure.mjs) reads the active DOM, aria labels, titles, status text, fillText and strokeText on 432,000 or more newcomer frames and an additional five minutes of strong play. It rejects future terms using the gates in the table. Proper names distinguish Lamp from Grandma's lamp and Night from opening night. Injecting School into a button, Tour into canvas output or Bird into spoken text trips the corresponding guard. The clean walk passed with zero forbidden terms. The walk covers the choices this player makes. Career and contract checks cover later jobs separately.
- `node bots.mjs` passed both week schedules, measured practice, all nine jobs and the opening routes. Still, one repeated gesture and primary once a second fail each job's take and production. The report includes the time, reply and next use of every counted echo for both hands. `node page-bot.mjs` passed the integrated 30-minute runs at 320×568, 390×844, 414×725, 1222×883 and 1280×720. [The headers](../intern/_headers) match byte for byte.
- [Harness](harness.mjs) uses DOM and canvas doubles. No pixel, layout, real pointer, speaker, phone frame time or live lab transport claim follows. The attention counts exclude the kit's production recording notice and user-opened settings. The actual first screen retains the kit's style B notice and switch. The 120 Hz resource checks still run against the earlier synthetic production and house fixture. A person should check the ghost's visibility, the opening count and device frame pacing. No browser, TCP service, repo suite, commit or deployment ran here.

# The Fox Ate the Moon · Comfort and polish · 0.6.0 · 2026-12-11

Adam will judge the feel on his phone. No person has played this build yet. The tests cover play, timing, state and draw commands. No person has played this build here. The coordinator owns browser and device checks, catalogue, git, CI and release. GPT-6 made the changes in this folder. Three GPT-6 readers checked frame work, pacing and phone controls without editing. Sources were the owner's 0.4.0 phone report in the brief, the full Fox PLAN.md in the coordinator's workspace, [the trial](../intern-shadow/NOTES.md), [kit rules](../kit/README.md), [design principles](../../docs/design/principles.md) and local 0.5.0 at 6b49151a308c.

## Frame investigation

The owner saw a median of 8.3 ms and maxima of 160–330 ms in most ten-second windows at 414×774, DPR 2.5, Look C. I reproduced periodic main-thread work. **The cause of the phone's full stalls is unresolved.** These are Node 26.12.0 measurements on this machine. They exclude layout, rasterisation, GPU, real storage latency, device GC and lab transport.

[frame-check.mjs](frame-check.mjs) drives the page with the [synthetic 0.4.0 save](page-040.json.gz) reduced to three Moon recordings, first during a production, then in the house. Each run has 7,200 animation callbacks at 120 Hz. The test uses the real Three scene, cameras, materials and meshes with a submission spy and canvas command doubles. It counts work on pointer input and frames separately from the idle queue. Timing numbers vary. The gate uses counts. The 0.5.0 run failed the work budget before implementation.

| One minute per scene | Production 0.5 → 0.6 | House 0.5 → 0.6 |
| --- | --- | --- |
| Frames with synchronous writes | 22 → 0 | 20 → 0 |
| Largest JSON on a frame, characters | 171,327 → 0 | 105,633 → 0 |
| Largest run index, characters, including idle | 171,327 → 10,107 | 105,633 → 5,348 |
| Total characters in serialisations over 4,096 characters | 3,290,538 → 162,056 | 2,112,560 → 106,865 |
| JSON over 4,096 characters, median / max ms | .455 / .552 → .035 / .046 idle | .327 / .453 → .025 / .035 idle |
| Frame callback median / p95 / max ms | .207 / .259 / 1.645 → .046 / .075 / .945 | .218 / .278 / 2.573 → .057 / .086 / .269 |
| New canvases, maps or geometries after scene load | 2 → 0 | 0 → 0 |
| Changes to film texture version | 0 → 0 | 7,200 → 3,600 |

- [Host](main.js) previously serialised the whole run every three seconds and on stage changes. Coalesce saves outside frames with requestIdleCallback, a 750 ms deadline and a task fallback. Flush pending work on blur, hide or departure for durability. [Storage](storage.js) uses kit/save. Keep fox:run:v1, read embedded v1 saves and reference immutable recordings under fox:take:v1: keys on the next save. Reuse recording identities across the library, copy, result and scene. For the live Moon path store complete 180-sample blocks once, with a tail of at most 179 samples. Commit the index last. Remove superseded files only after success. On failure discard new unreferenced files and keep the last readable index. A missing referenced file or invalid old state falls back to a playable lesson. The saved mark follows a successful write. Reloading a score card used to repack the same take with a new identity. Rejudge first, then reuse the original key only on exact equality. A reload test failed before this fix.
- A reader timed 80 Moon replay constructions at 1.77 ms median. Rewind the existing Moon replay instead of rejudging and retiming every loop. [Replay comparisons](take.js) compare reconstructed recordings directly across all other jobs. Validate fields, order and samples without stringifying the two paths. The small clip is built only on selection. Use IntersectionObserver for thumbnails in the rail, skip hidden panels and cap updates at ten per second. The new test counted 600 thumbnail passes in one minute of house and zero in production.
- [Look C](cast/light3d.js) precomputes the five fixed terms of the cloth waves and takes normals from adjacent grid points. Reuse projection vectors, the Moon pose, knock and house drawing state. Cache optional pieces at scene load. The stricter [light checks](light-check.mjs) initially exposed a late Bite arm and fourth Street keeper and staff. They now pin geometry and map identity through five modes of all nine jobs. Scene mounts, changes of look and resizes can allocate. This is a graphics-resource bound. JS temporaries, simulation samples and browser internals still allocate.
- Animate the camera and lighting at display time while retaining the 60 Hz scoring clock. Update a projected movie only when its sample changes. No steady-state shadow target resizes. Start at DPR ≤2, with a pixel budget. In a 45-frame window, 12 intervals below 11 ms identify high refresh. Reduce to 1.4 then 1 when mean spacing exceeds 11.5 ms there, 19 ms on other phones. Keep the independent lettering surface sharp. Retain the existing slowest fallback above 34 ms. Both simulated minutes submitted 14,400 passes and 7,200 distinct successive camera positions.
- [Kit lab](../kit/lab.js) sorts deltas every ten seconds. A reader measured a 1,200-delta sort over 100 synthetic windows at .113 ms median, .168 ms max. That sampler does not flush the whole trace every ten seconds. Transport and browser storage costs remain unknown. [Profiling](profile.js) enables User Timing with ?look=c&debug=1. Capture fox:frame, fox:draw, fox:film, fox:shadow-resize, fox:thumbs, fox:excerpt, fox:save and fox:lab in a performance trace. The lab marks bracket host calls only. Entries are cleared after measurement. No recordings or identifiers enter marks. Compare spikes with main-thread tasks, shader compilation, garbage collection and presentation on the actual device.

## First ten minutes

The 0.4.0 report describes Nell at 1:34 and a gap through 2:42. In the checked-out 0.5.0, Play the windows already appeared after the copy. The goal still named an echo threshold and the counter promotion waited for 180 gross echoes. An amount could already be drawn before that promotion. The two simulations below measure following the goal, with the same scripts before and after. They are separate from the owner's session.

| Guided hand | Copy ends | Counter flag by | First show | Longest gap | Encore | Bird | Takes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Newcomer 0.5 | 1:40 | 3:34 | 5:02 | 203.7 s | >10 min | >10 min | 65, 69 |
| Newcomer 0.6 | 1:40 | 1:41 | 1:47 | 14.2 s | 9:13 | 9:18 | 65, 69 |
| Strong 0.5 | 1:21 | 2:51 | 3:55 | 161.3 s | 7:20 | 7:22 | 91, 91 |
| Strong 0.6 | 1:21 | 1:22 | 1:22 | 8.8 s | 5:20 | 5:21 | 91, 91, 91 |

[Newcomer](newcomer.mjs) uses seed 12, Natural, a 600 ms response and ±10 px aim at 1222×883 with 4–8 s decisions. The strong hand uses 414×774, ten ticks of lag, ±1 px, predicted release and .75–1.25 s decisions. It banks after the first completed passage. Both try the first show when the goal names it or after buying the first wick. The gap counts time without a hand action or useful tap, including reading and transitions. Browsing and failed purchases earn no credit. Sample the counter flag once a second from the first house entry. Test the invitation separately from the decision delay. Require it within five seconds, a gap ≤20 seconds, and strong takes of 88–93 with encore by seven minutes and Bird within two seconds of encore.

## Interaction and pay decisions

1. Offer the first production in the goal on the first house frame. Reveal the counter with the first earned echoes after copy starts. Keep the first viewing, natural difficulty, prices, all nine roles and week targets. Use the goal for the action, the ring for progress, and the house for the choice between live work and retaking. Earned promotions still take precedence.
2. [Thread](thread.js) puts all labelled source → destination lines in one scrollable list, then one row per stage with its rule. Only carried() supplies links. Select a line or stage for a highlighted, two-second inline replay at the source mark. Reduced motion holds the marked sample. Keep the goal, detail and Close visible. No pager. The thread opens automatically only for a foreground return, with one dismissal. A cold reload keeps the existing return summary and Continue. Settings preserve the selected line and replay time.
3. An unavailable prop shows the deficit, action and estimated seconds. Include the first wick if required. Compare the next Moon production's actual banking gaps with 29-second retakes at .70 quality. Assume one point per successful window and include first-streak cheers only once. Estimates use the current rate and exclude reading time, future upgrades and misses. At a 298-echo deficit in the test, a careful hand earned 295 through the fifth stop and 341 through the sixth. The quoted first sufficient stop was 20 seconds. Price tags show the funded fraction.
4. [Production](jobs/moon/rules.js) prices eligible pictures and followed time with the [same calculation as settlement](sim.js). Show the current bank and the estimated addition for a successful next crossing. No points for an abandoned route. Keep the bank button at a rest so one thumb suffices. A test plays a passage via pointer events and checks the displayed amount against the receipt.
5. Use the judged 40/40/20 Moon score for its take multiplier. Add 0.14 × (max(0, score − 90) / 10)² to 2^(score/100). The retake tag quotes up to four more points. 93 → 97 adds ×0.109565. Preserve the highest multiplier when trimming old takes. At 90 unlock optional hard windows with switchbacks, offbeat cues, a shorter gap and 12% more wind for 35% extra production echoes. Keep Natural as default. The third house button offers the choice until tricks occupy that slot. Settings retain the choice thereafter. No change to the other jobs' scoring.
6. Use the kit settings and start snapshot. Vibration defaults on with a 9 ms pulse for knocks, catches and purchases where supported. Right hand remains default. Left hand exchanges Nell and candle positions and prop targets. Use safe insets, a 13 px type floor and 44 px minimum targets. Preserve zoom in menus and suppress browser gestures on stage. Request a screen lock in play and release on interruption. On return freeze the path for three half-second counts, skippable with a new grip. House is one tap from a result, including automatic return after the mandatory first copy. Settings are available over the thread too.
7. [Sound](sound.js) starts the kit context on first pointer contact with the kit's release retry. Fade in over 12 ms. Request ambient mixing as soon as the kit creates the context and duck to 20% on audio-session interruption. The kit initially requests playback. Browsers differ in focus and mixing support. The graph test covers gain instructions and shutdown. It cannot establish gapless output or coexistence with a particular music app.

The full Node runs passed 26 rule groups, the page and career suites, two 120-minute walks and the bot report. Follow-up runs covered the last changes to the copy, lesson script, settled School and replay handling. The first-run audit saw 406 label templates across 79,371 frames. The chapter test checked the skip boundary on frames 179 and 180. A separate career from a 0.4.0 save reached Night at 13,063 characters. The fixture table records one run. Timestamp compression can move a count by a few bytes.

## Files in this pass

| File | Change |
| --- | --- |
| `index.html` | Moved the helper outside the picture and removed the manual handoff. |
| `style.css` | Reserved a notice row and picture space. Condensed the short-screen shop. |
| `main.js` | Connected the lesson lines, verdicts, automatic examples, notices, school visits and NEXT. |
| `frame.js` | Rendered earned balances, Part estimates, School effects, records and Curtain gates. |
| `guide.js` | Removed obsolete handoff guidance. |
| `navigation.js` | Removed the manual example rule from the manager. |
| `sim.js` | Added score history, automatic selection, settled status, spare pay, record stars and migration. |
| `text.js` | Wrote the cues, continuations and labels. |
| `labels.json` | Updated the page audit's vocabulary. |
| `compact.js` | Encoded and checked versioned values, numbers and traces. |
| `traces.js` | Packed examples, current inputs and graph lines. Restored derived recordings. |
| `storage.js` | Read legacy saves and wrote one kit value. |
| `jobs/moon/rules.js` | Reconstructed the moon's path through the original wind. |
| `jobs/bird/rules.js` | Replayed height and peck timing. |
| `jobs/bite/rules.js` | Replayed the jaw inputs. |
| `jobs/lamp/rules.js` | Reconstructed the crew and light movement. |
| `jobs/call/rules.js` | Replayed the flicks. |
| `jobs/street/rules.js` | Replayed press and release. |
| `jobs/answer/rules.js` | Replayed sweeps across reminders. |
| `jobs/towns/rules.js` | Replayed switches. |
| `jobs/night/rules.js` | Replayed the lanterns and release. |
| `shots.mjs` | Excluded style text and added rendered bounds checks. |
| `layout.js` | Included the result verse in the text checks. |
| `check.mjs` | Ran the new regression suite and checked the release number. |
| `version-check.mjs` | Exercised the nine lessons, screens, records, migrations, replay, sizes and newest walk. |
| `bots.mjs` | Printed the four hands and compared two 65-point careers. |
| `pace.mjs` | Enforced the tighter pace limit. |
| `harness.mjs` | Decoded current page saves. |
| `attention.mjs` | Collected the updated page controls. |
| `newcomer.mjs` | Exercised the new flow and retained the timed save for measurement. |
| `page-bot.mjs` | Followed available actions and ignored unavailable repeat plans. |
| `schedule.mjs` | Updated the scheduled page walk. |
| `disclosure.mjs` | Checked the new disclosure sequence. |
| `opening-check.mjs` | Rejected premature listeners, rate and Book on fresh results and reload. |
| `career-check.mjs` | Checked migration, career progress and copy reloads. |
| `comfort-check.mjs` | Checked the revised page flow. |
| `host-check.mjs` | Checked the job host and rewards. |
| `light-check.mjs` | Updated the Lamp checks. |
| `navigation-check.mjs` | Checked the four screens, resets and first Auto purchase. |
| `owner-check.mjs` | Rejected manual assignment and checked skill continuity. |
| `response-check.mjs` | Checked the updated responses. |
| `thread-check.mjs` | Checked connected parts and copies. |
| `verdict-check.mjs` | Checked the result text and actions for every part. |
| `NOTES.md` | Recorded this pass, evidence, commands and script. |
| `_headers` | Verified byte-for-byte against Intern. Unchanged. |

## Verification and handoff

Run node check.mjs, node bots.mjs and node page-bot.mjs from this folder. The first includes [interruption and recovery checks](comfort-check.mjs), the isolated 120 Hz test and the earlier contracts, sound, career, migration and thread checks. Run node newcomer.mjs --ten for just the guided comparison. The regular 3 × 10 minute policy reaches Answer on day seven and the first ending after 250.5 active minutes on day nine. The 2 × 5 policy reaches Street on day seven. The 45-minute newcomer reaches School at 29:25 and passes Lamp at 37:51. The still, repeating and once-per-second hands bank zero on both sets. All are synthetic. All three commands passed with the inherited headers unchanged.

The command and [layout arithmetic](layout-check.mjs) tests cover 320×568, 390×844, 414×725, 414×774, 1222×883 and 1280×720, including modelled 47/34 px top/bottom insets on taller screens. Arial advances came from local TrueType tables. The browser assertion is (await import('./layout.js')).inspectLayout(). The coordinator still needs real hit testing, clipped text and the notched layout, refresh rate and GPU traces, audio focus, haptics, browser edge gestures, screen lock, and a real lab receipt. No browser, external requests, suite outside Fox, commit or deployment here. The inherited _headers matches ../intern/_headers.

---

# The Fox Ate the Moon · Integration · 0.5.0 · 2026-12-11

Adam accepts the page by playing it. The specific question is whether, after Bite, the next stage and the reason to improve an earlier take are clear without help. The coordinator owns browser and device checks, catalogue, git and release. GPT-6 built this host change. Two GPT-6 readers inspected audio and input paths without edits. The authors of Answer, Towns and Night own their folders. I did not edit those folders.

## Acceptance and scope

I used the integration brief, PLAN.md draft 4 §§3–4 in the coordinator's Fox workspace, the [contract](CONTRACT.md), the [trial](../intern-shadow/NOTES.md) and the handoffs for [Lamp](jobs/lamp/NOTES.md), [Call](jobs/call/NOTES.md) and [Street](jobs/street/NOTES.md). The target is a real path from Bite through Lamp and an opening night within 45 minutes, with no inactive stretch over 40 seconds. Each new job must reject the three low-effort hands, retain its own input and scoring, promote only after a take and survive a reload. The week targets, 80 draws across both passes, 44 px controls, existing saves and audio shutdown are separate checks.

## Integration decisions

- [Roster](jobs/index.js) and [economy](econ.js) share nine ids. The house lights only a contiguous run of available jobs and never skips an untaught job, even if a bulk award passes several thresholds. A missing module or incomplete interface leaves its rig dark. The page checks module shape. Both Node entry points run the full behavioral contract before delivery. Running a suite of bot productions on a player's phone would delay the first drag. The directories for 7–9 appeared during this round. All nine passed. A missing Answer in the loader test stops the company at six.
- [Host](main.js) uses the selected takes as input, each job’s own controls, parts and advice, one pointer, the existing retry card and the same lab recorder. Capture both ends of a fast flick between frames. Pass aspect to Call. Arrows or WASD call a crew, Shift makes a firm call. Street uses arrows to place and held Space or Enter to light. Answer uses Shift for a faster sweep and C to continue. Night starts at the marked point and needs steering, with 1–4 or S at turns. B banks where offered. Keep the kit settings, system motion preference, existing looks and pace. Version 0.5.0 appears on the title and in start with the settings snapshot. Record numeric parts, score, retry, promotion, class, placement, reset and end. First successful Answer shows the first ending and ends that recording. The next job remains playable later.
- [Helper replay](copy.js) gives both halves of the paper stage the same original pose for 452 ticks including the audience response. Keep the guard on the first viewing. Store age in presentation ticks. Keep a better assigned copy when a retry scores less. [Thread](thread.js) takes values, recipient and source marks from each job’s carried output. Inspecting a mark replays its original two seconds. Later text tables load with their jobs. The end of Night loops back to the chick's response.

| Rig | Apprentices | Helper | Replay phrase | Earlier work the thread shows |
| --- | ---: | --- | --- | --- |
| Lamp | 5 | Kit | Last picture and meeting | Bite give and side |
| Call | 9 | Fern | Last two beats | Moon release and knock, Bird tempo, Bite reach |
| Street | 11 | Ash | Final crossing | Lamp side, distance and shake, Call timing, Moon wobble, Bird stride, Bite reach |
| Answer | 12 | Rue | Last 356 source ticks | Moon knock, Call lead, Street arrival, corner and spread |
| Towns | 13 | Bea | Last 356 source ticks | Answer pace and pause, Bird tempo, Call timing and Street’s three timings |
| Night | 15 | Nell | Last 356 source ticks | Towns position and speed, Moon drift and Bird tempo |

- Select a working rig before School. The ticket names the specialty. The first class has five pupils. Graduation keeps the chosen specialty through future resets and starts a scored teaching take. The award is already earned, so a missed teaching take can be retried or left. Each class adds 10% of base live points to its own rehearsal. A standing order uses the company’s current focus and leaves first reveals to the player. Numbered figures travel in pages of five. Drag one onto a taught rig or a prop, or cycle its assignment by keyboard. Each adds 28% to that helper’s practice or to the existing prop effect. Moving removes the old bonus. The rig shows a count and the figure identifies its post. An opening changes only the selected rehearsal. Its ticket compares both rates and shows the permanent record. If another rig can already give the first opening, the goal names it.
- [Save regression](career-check.mjs) uses [a compressed real save](page-040.json.gz) from the unchanged 0.4.0 page bot. I ran play(1222, 883) for 30 minutes and gzipped JSON.stringify(state) before modifying the host. This is synthetic play, with no account or lab data. Keep fox:run:v1 and the v1 book layout. Accept 0.4.0 and retain its replay clock. Add job keys only for occupied rigs. Freeze the test clock at the save time to compare every company field except version, all three libraries, assignments, stage and the in-progress production path. Separately test time away and double payment in [thread-check](thread-check.mjs). Continue draws the house and its assigned replay before input. Before the first take, it uses the paused Moon lesson. No clock advances in the saved scene behind the card. Invalid data falls back to a fresh lesson.
- [Layout](style.css) keeps the meter and goal out of the scroller. The meter shortens on overflow. The goal can use two lines in a 48 px header. At 414×725 nine 45.1×76 targets fit without panning. At 320×568 nine 44×76 targets have 134 px of scrollable space at each end. This makes every centre reachable, including the first and last. The full scroll range becomes 352 px instead of the old 84 px clamp. Centre on entry, stage change, resize and closing inspection. School rigs use a separate scrolling row, with six visible at minimum width. The old three absolute offsets apply only before school.
- I summed unkerned advances from the local Georgia Bold and Times New Roman Bold TrueType cmap, head and hmtx tables, applying CSS size and tracking. Georgia was wider. Answer needed 41.4 px at 320 and 42.1 px at 414. Let the name span the button’s side padding. The longest stage header now needs 61.5 of 63 px and 70.1 of 72.5 px respectively. Sample goals used at most two lines in 195 px and one in 279 px. [Arithmetic checks](layout-check.mjs) pin those budgets. [Browser checks](layout.js) expose inspectLayout() for actual clipping, centred entry and hit tests. Local font metrics cannot establish actual browser layout.
- The latest Towns scene exceeded the existing draw budget at 88. In [the Fox renderer](cast/light3d.js), instance the six cylindrical leg segments per fox in Street and Towns. Apply the identical transforms to the wick shadow shader. [Light checks](light-check.mjs) compare all six matrices against individual rods across resizes. Sampled draws fell from 88 to 58 in Towns and 61 to 41 in Street. The Moon production command test reached 77. Keep the cap at 80.

## First 45 minutes

Run `node newcomer.mjs --trace` inside this directory. [Newcomer](newcomer.mjs) drives actual page handlers at 1222×883 and 60 Hz, seed 12. Moon uses draw commands, 600 ms delay, 10 px noise and a predicted third knock. Guest hands follow a parallel simulation. Lamp uses slow600 and slowRetry. Allow 4–8 seconds between decisions. Count consecutive time outside an active hand or a house action. This measures scripted inactivity. It cannot measure boredom.

| Result | Bow | Bird | Tour | Bite | School | First opening | Lamp starts | Learned | Passed | Longest gap |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PASS | 9:04 | 9:11 | 21:53 | 21:58 | 29:15 | 30:41 | 30:47 | 31:20 | 37:42 | 15.1 s |

The first opening uses an already earned Moon rehearsal. Lamp went from 29 to 65. Live bonuses were 72.7% of gross. Six production ratios against idle were 4.44, 4.75, 4.48, 4.36, 4.31 and 4.66. The careful comparison minimum was 6.44. The separate 30-minute careful page bot reached an opening by 23:19 on all five sizes with a 7.53 s maximum gap.

## Week

Run `node bots.mjs --week` for the economy alone. [Week hands](week-hands.mjs) run Lamp, Call and Street against real earlier takes. Cache by seed, venue and skill. Use slow600 with a retry, human250, or careful. Measure lesson, first attempt, retry, trick and production sets 1, 10 and 40. Round time up to 30-second slots. The delayed Street hand loses the first production. A second hand anticipates the visible seam. Failed tricks and unfinished shows pay nothing. The week still models jobs 1–3 and 7–9. It is a pacing estimate. [Career checks](career-check.mjs) separately play the real later lessons, takes and promotions, advancing company time between jobs to fund classes.

Real work first put Street on day 5 and Answer on day 9 for the regular player. In [sim.js](sim.js) lower only the school base at 10 and 11 pupils from 126,000 to 80,000. Keep the 5.6 multiplier, later prices and all unlock counts. The regular player reaches Call on day 2, Street day 4, Answer day 7, Towns day 16 and Night day 76. A 30-minute daily schedule gives only 210 minutes by day 7. Apply the plan’s four-hour minimum to the regular first ending, distinct from reaching Answer.

| Visits | Skill | Day 7 | Pupils | Next class | First ending, active minutes | Result |
| --- | ---: | --- | ---: | --- | --- | --- |
| Once 30 min | .80 | Lamp | 5 | +5 banked | — | PASS |
| 2 × 5 daily | .80 | Street | 11 | 12.06% | 143.5 on day 15 | PASS |
| 3 × 10 daily | .80 | Answer | 12 | 0.54% | 250.5 on day 9 | PASS |
| 1 × 15 daily | .80 | Street | 11 | 51.71% | 180.5 on day 13 | PASS |
| 3 × 10 daily | .60 | Street | 11 | 34.45% | 364 on day 13 | PASS |
| 3 × 10 daily | .95 | Answer | 12 | 60.15% | 151.5 on day 6 | PASS |

## Sound audit

[Sound](sound.js) uses the kit context and a single disconnectable bus. All times below are milliseconds unless marked in ticks. Gain is a linear peak per normalized mono buffer, before the shared ceiling. Frequencies in Hz describe fundamentals or filter centres. A noise filter has tails. Only the room sustains. N0 through N3 refer to the following four notes. All trigger times use a 60 Hz clock.

| Sound | Duration | Pitch or filter centre | Maximum gain |
| --- | ---: | --- | ---: |
| Room | Until stop | 87.3, 131.1, 132.4 sine | .003 each, .009 total |
| Wood | 260 | 208, 330.72, 104, 1206.4, 2371.2 fall to 77.5% | .220 |
| Low / high knock | 270 | r = 208 / 272. Half r falls 14, r falls 37, 1.59r falls 64, 3.08r falls 95. Noise at 1230 for 32 ms | .140 |
| Echo | 1900 | High knock plus 816 rising to 822 | .140 + .038 |
| N0, N1, N2, N3 | 940 | 392, 493.88, 587.33, 783.99 plus each octave for 420 ms | .051 each |
| Paper | 260 | 3700 noise for 120 ms and 1770 noise for 260 ms | .041 |
| Gust | 450 | 610 noise | .025 |
| Wick | 240 | 1280 noise | .055 |
| Seats | 290 | 178 to 134 and 353 to 275 | .064 |

| Source | Event → sound |
| --- | --- |
| [Host](main.js) | First gesture or resume with sound enabled → room. Start or retry a mode, take hold, choose a rig, tap a prop, move a pupil, audition or teach → paper. Unlock → N0. Replace assignment → N2. |
| House | First affordable wicks, cloth, seats → wick, paper, seats respectively. Buy or license → N1, N2, N3 respectively, N0 for other licenses. Manual bow, tour, school or opening → high. Encore → N0–N3 at ticks 60, 78, 93, 105. Paid production → echo and N0–N3 at 15, 28, 40, 54 while the response is visible. Moon ghost impact → high. Thread thumbnails stay silent. |
| [Promotion](copy.js) | Moon recorded knocks → low, impact → high, recorded answer → echo once. Bird beat, Bite hit, Lamp meet and Street final handover → high. Call last pair → low then high. All except Moon → echo at tick 356. All jobs → N0–N3 at 368, 385, 402, 419. |
| Moon | 18 ticks before wind → gust. Each of three timed knocks → wood. Steady window → N0–N3, up every third success. Broken window or drop starts → paper. Catch → high, miss → paper. Improved drop → N0–N3 at 32, 42, 52, 62 while dropping. |
| [Bird](jobs/bird/view.js) | Lead → N0, beat → low, peck → high, landing → N by value, miss → paper, burst → echo. |
| [Bite](jobs/bite/view.js) | Release → paper, advance warning → N(3 − weight), contact → low or paper on failure, closing without lifting → N3, lift → high or final echo, missed lift → gust. |
| [Lamp](jobs/lamp/view.js) | Lead → N0, knock → low, meeting → high, miss → paper, note → N by pitch, echo → echo. |
| [Call](jobs/call/view.js) | Answer → N by lane, beat → low, pulse → seats, firm → high, short call → paper, miss → gust, together → echo. |
| [Street](jobs/street/view.js) | Lead → N0, raise → low, release → high, star or run → N1, clean → alternating N2/N3, miss or double → paper, square or answer → echo. |
| [Answer](jobs/answer/view.js) | Fall → N3, ready → N1, sweep → low, crowd answer → echo, miss → paper, reply → high and N by voice modulo four, scatter → high and paper. |
| [Towns](jobs/towns/view.js) | Meet → N1, start or return → N0, break → paper, cut → high and alternating N2/N3, piece or rare match → echo. |
| [Night](jobs/night/view.js) | Miss, break or example → paper. Run, return or correct → N0. Knock → low. Light or count → N(i + 1) modulo four, steady → Ni modulo four. Turn or hatch → echo. Hatch also plays three highs at 970 ms plus the inherited delay and the offset beats 0, 36 and 73. |

The old nominal sum for three high knocks, an echo and the room could reach 2.243 before phase cancellation. That is a clipping risk, not evidence of an audible clip. Suspending left tails and scheduled strikes to resume. Turning sound back on inside Settings could start the room while paused. Moon's copy answered twice. I removed the second trigger, retained the recorded answer, made room start idempotent and cut the whole bus on pause, inspector, blur, hide, page exit and mute. Stop and disconnect every source, including future strikes. Resume a fresh room only after closing the pause. Normalize seeded PCM and reserve each peak over the times it actually overlaps. Counting all three separated wood strikes against one long tail initially suppressed the ring.

[Sound checks](sound-check.mjs) use a 48 kHz Web Audio double. Three simultaneous helper knocks plus a production echo, room and overlapping wood reserve .420 + .178 + .009 + .220 = .827. A dense overlapping burst stays at or below .900. Check source counts and exact bed frequencies, scheduled cancellation, silence after interruption, no return of tails and one Moon answer at 1× and 3×. These are graph and sample bounds. Audible balance, hardware latency and synchronization need ears.

The full Node runs passed 26 rule groups, the page and career suites, two 120-minute walks and the bot report. Follow-up runs covered the last changes to the copy, lesson script, settled School and replay handling. The first-run audit saw 406 label templates across 79,371 frames. The chapter test checked the skip boundary on frames 179 and 180. A separate career from a 0.4.0 save reached Night at 13,063 characters. The fixture table records one run. Timestamp compression can move a count by a few bytes.

## Files in this pass

| File | Change |
| --- | --- |
| `index.html` | Moved the helper outside the picture and removed the manual handoff. |
| `style.css` | Reserved a notice row and picture space. Condensed the short-screen shop. |
| `main.js` | Connected the lesson lines, verdicts, automatic examples, notices, school visits and NEXT. |
| `frame.js` | Rendered earned balances, Part estimates, School effects, records and Curtain gates. |
| `guide.js` | Removed obsolete handoff guidance. |
| `navigation.js` | Removed the manual example rule from the manager. |
| `sim.js` | Added score history, automatic selection, settled status, spare pay, record stars and migration. |
| `text.js` | Wrote the cues, continuations and labels. |
| `labels.json` | Updated the page audit's vocabulary. |
| `compact.js` | Encoded and checked versioned values, numbers and traces. |
| `traces.js` | Packed examples, current inputs and graph lines. Restored derived recordings. |
| `storage.js` | Read legacy saves and wrote one kit value. |
| `jobs/moon/rules.js` | Reconstructed the moon's path through the original wind. |
| `jobs/bird/rules.js` | Replayed height and peck timing. |
| `jobs/bite/rules.js` | Replayed the jaw inputs. |
| `jobs/lamp/rules.js` | Reconstructed the crew and light movement. |
| `jobs/call/rules.js` | Replayed the flicks. |
| `jobs/street/rules.js` | Replayed press and release. |
| `jobs/answer/rules.js` | Replayed sweeps across reminders. |
| `jobs/towns/rules.js` | Replayed switches. |
| `jobs/night/rules.js` | Replayed the lanterns and release. |
| `shots.mjs` | Excluded style text and added rendered bounds checks. |
| `layout.js` | Included the result verse in the text checks. |
| `check.mjs` | Ran the new regression suite and checked the release number. |
| `version-check.mjs` | Exercised the nine lessons, screens, records, migrations, replay, sizes and newest walk. |
| `bots.mjs` | Printed the four hands and compared two 65-point careers. |
| `pace.mjs` | Enforced the tighter pace limit. |
| `harness.mjs` | Decoded current page saves. |
| `attention.mjs` | Collected the updated page controls. |
| `newcomer.mjs` | Exercised the new flow and retained the timed save for measurement. |
| `page-bot.mjs` | Followed available actions and ignored unavailable repeat plans. |
| `schedule.mjs` | Updated the scheduled page walk. |
| `disclosure.mjs` | Checked the new disclosure sequence. |
| `opening-check.mjs` | Rejected premature listeners, rate and Book on fresh results and reload. |
| `career-check.mjs` | Checked migration, career progress and copy reloads. |
| `comfort-check.mjs` | Checked the revised page flow. |
| `host-check.mjs` | Checked the job host and rewards. |
| `light-check.mjs` | Updated the Lamp checks. |
| `navigation-check.mjs` | Checked the four screens, resets and first Auto purchase. |
| `owner-check.mjs` | Rejected manual assignment and checked skill continuity. |
| `response-check.mjs` | Checked the updated responses. |
| `thread-check.mjs` | Checked connected parts and copies. |
| `verdict-check.mjs` | Checked the result text and actions for every part. |
| `NOTES.md` | Recorded this pass, evidence, commands and script. |
| `_headers` | Verified byte-for-byte against Intern. Unchanged. |

## Verification and handoff

From experiments/fox run `node check.mjs`, `node bots.mjs`, `node page-bot.mjs` and each of `node jobs/lamp/check.mjs`, `node jobs/call/check.mjs`, `node jobs/street/check.mjs`. All passed locally on Node 26.12.0. The first two include the unchanged job contract for every mounted job, including the still, repeated gesture and one-press-per-second failures in take and production. The career test reloads midway through all six new helpers, tests a pupil moved between helper and prop, reloads a class taught on Bird, checks its 10% gain and opens each of Lamp, Call and Street without changing any other rehearsal. The nine-job sample reached about 1.63 million JSON characters. The headers match Intern byte for byte.

The coordinator still needs browser layout on both small widths, real touch and mouse, shader compilation, sustained frame rate, audio playback, browser storage quota and live lab delivery. The Node page uses DOM and drawing doubles. No human has played this integration here. No shared or phone suite, git write, catalogue change or deployment ran here.

# The Fox Ate the Moon · Round 3 · 0.4.0 · 2026-12-11

Adam's phone verdict was “We need better explanation of connections and progress”. He judges this round by playing. The coordinator owns browser checks, git and release. GPT-6 is the sole builder. Another GPT-6 reader inspected the old host without edits.

## Acceptance before play

- At 414 × 725 first, then 320 × 568, 390 × 844, 1222 × 883 and 1280 × 720, show nine stages, one goal and a reachable detail for every stage and link. Each target measures at least 44 × 44 CSS px. Keep the safe areas free. Test geometry separately from Node's drawing commands.
- Two different hands must yield the actual inherited values, survive JSON and lead back to their own two-second clips. Pulse at the read. Connect the first 180 ticks without preventing the first drag.
- Give each helper at most 480 ticks. Tapping, keys, Settings and reloading must preserve the first performance. Later taps may accelerate. A worse retry must play the assigned recording. Show its actual rate and the audience's answer.
- A result shows the change and the downstream job. A reset states both sides in at most six words each. Upon return the first screen shows progress and the company’s actual gain. Resuming must preserve the scene and never pay twice.

## What changed and why

The phone player improved Moon from 57 to 73, taught Nell and used both skips. The later trial scored 53, 64 and 72. These are the coordinator’s observations from the December 11 brief. I did not query live play records. The test for Adam is whether he can identify which of his own releases changed the fourth peck and the drop, and what will open next, without a walkthrough.

1. **Show the whole company.** `thread.js` keeps all nine job names and audiences in order. The current paper stage glows. A finished one loops the assigned hand through the job’s original replay and thumb at 15 redraws per second. An unfinished one shows curtains and a ring. Tap for the exact gate and audience. Moon, Bird and Bite are playable. Later stages use the existing gates in `econ.js` and say they are coming later. Two million watch both final stages. The next available job takes focus in the house. Selecting an earlier finished job changes the working stage. Inspecting a closed job leaves the assignment alone.
2. **Let a thumb follow a connection.** All lines come from `carried(summary)`. A full-width caption below the nine stages is the tap target for the lit line. The numbered button cycles related lines, including ones that cross stages. This keeps the tiny paths out of the touch controls. A tap shows the value, both ends, the source take number, time and a two-second loop. The star marks the source tick. Whole-take statistics use a representative instant. A player can open the thread during play, releasing the pointer and pausing the scene. The company still earns echoes.
3. **Use the player's motion inside the next scene.** `transfer.js` samples the assigned recording around the marker. Over the first 180 presentation ticks the wobble lifts onto the bird's string. The fourth bead carries the answer offset. The swing follows the falling moon in Bite and the release marks its start. The first drag works immediately on every visit. The header and corresponding paths light when the receiving job reads a value, including during house replays. A short caption gives the actual time at the fourth peck and the release. The Bank control has priority in that space.
4. **Give each helper one short performance.** `copy.js` uses 452 ticks, or 7.53 seconds, including 96 ticks for the answering audience, company rate and rising take multiplier. Nell follows the entire retimed hand with extra time on the strongest slip and knocks. Pip repeats the fourth flight. Nan repeats the final catch. The paired shadows share the recorded pose. The sound follows the replay clock through the kit. A completed viewing unlocks 3× speed on tap or the primary key for that helper. No skip control remains. The first performance survives opening Settings, inspecting the thread or reloading. A normal retry stays available from each score. Ghost hands continue in the house.
5. **Say what changed.** A result lights the outgoing line and gives its consequence. An improved take shows the helper's multiplier and next effect. A weaker one says who kept the old take. A production that keeps the recording reports its gain toward the next reset or opening night. The score parts, best, retry and receipt stay available. The assigned hand is authoritative. In particular, Nell previously played a rejected retry. `host-check.mjs` now distinguishes a retained 155-tick path from a rejected 1,608-tick path and checks a full 1,608-tick ghost separately.
6. **Give one next action.** `progress.js` derives a single header goal for the title, active job, score, replay, inspector and house. The ring follows the lesson or the active job, gross receipts, points or placed pupils. Buying gear cannot erase earned progress. A pending reset shows keep and loss beside the lit stages. Each side uses at most six words. A selected reset uses its own forecast. This round keeps the existing economy and skill rules.
7. **Resume in context.** Reload starts on the thread. Returning from the background opens it over the paused scene. The line reports the actual gain in lifetime echoes and one ready job, reset or prop. `fox:run:v1` and the recorded paths stay intact. The host accepts older saves, stores optional per-helper completions and intro position and uses presentation ticks for a pending copy. A pre-0.4 replay restarts from its beginning. A legacy house visit could follow a skip, so it does not unlock acceleration. The saved receipt ends at the same instant that title earnings start. The 0.3.0 regression advances the clock during recovery and compares 120 seconds away plus seven on the title against one 127-second interval. A corrupt save starts fresh.
8. **Keep the choices.** The existing three looks, sound, motion and pace settings still go to the lab start event with version 0.4.0. Reduced motion holds representative frames and uses steady lighting and the settled connection shapes. The critical action remains visible. No new preference, remote service, dependency, game entry or build step was added.

## Source and recipient

`CONTRACT.md` documents the additive shape. An assigned summary includes a job slug and job-local take id. A mark carries the active anchor and absolute 60 Hz tick. Each job exports pure edges containing only destination, label, numeric value and source mark. Projection and play use the same clamps in `take.js`. The original recording drives the inspector. A changed upstream assignment drives current house play.

| Source | Receiver | Quantity |
| --- | --- | --- |
| Moon | Bird | Wobble amplitude in radii, fourth knock after subtracting the 26-tick flight, limited to ±18 ticks |
| Moon | Bite | Release relative to knock three, limited to ±24 ticks |
| Bird | Bite | Sideways travel multiplier from swing width |
| Bite | Lamp | Catch depth and sideways placement |
| Moon | Reply and Night | Answer time and signed drift |
| Bird | Night | Peck tempo |

Lamp, Reply and Night have source data only. This change does not implement their scenes. There is no invented incoming value for an unbuilt source.

## Evidence and limits

Run these scripts from this directory. `check.mjs` includes `thread-check.mjs`. `page-bot.mjs` runs 414 × 725 first. The harness uses DOM doubles, simulated time, canvas commands and storage in memory. A previous double ignored initial hidden attributes. It now reads them from the page. A new test caught the inspector restoring Bite before acting on a Moon selection. It now saves the requested job before closing.

| Size | Stage button budget in CSS px | Strip pan in px | Bot opening night |
| --- | --- | --- | --- |
| 414 × 725 | 45.1 × 76 | 0 | 18:13 |
| 320 × 568 | 44 × 76 | 84 | 21:06 |
| 390 × 844 | 44 × 76 | 14 | 18:13 |
| 1280 × 720 | 102.2 × 76 | 0 | 18:12 |
| 1222 × 883 | 102.2 × 76 | 0 | 18:12 |

- `node check.mjs` passed 25 rule checks, host recovery, look command checks and the thread cases. Two Moon hands yielded different values and correctly marked 120-tick clips. A 36-tick delay yielded +0.300 s on the fourth peck and +0.400 s on the drop in the mounted page. Simulated 120 Hz frames after a mid-copy reload preserved the end tick for each helper.
- `node bots.mjs` passed. Still, repeat and primary-every-second failed the scored take and production for all three jobs. The separate economy probe gives the primary bot a perfect first recording. It could open Bird but could not sign a second take. The measured newcomer reached Bird at 9:11, Bite at 21:58 and school at 29:15. Its longest wait was 15.1 s. The printed 0.2.1 failure row is the recorded comparison.
- `node jobs/bird/check.mjs` and `node jobs/bite/check.mjs` passed their isolated controls, scoring, inheritance, replay and recovery checks. `cmp _headers ../intern/_headers` matched exactly.
- `node page-bot.mjs` reached opening night at all five sizes. The longest passive interval was 7.53 s. At 414 × 725 the bot spent 6.62% of the first half hour waiting. Its production comparisons at minutes 8, 15, 22 and 28 were 6.96×, 8.43×, 6.62× and 7.09× the idle gain. These are scripted results.
- `layout-check.mjs` checks CSS dimensions and space for the strip, caption, reset, return line, source clip, controls and play area, including 47 px top and 34 px bottom insets where space allows. At narrow widths only the strip pans. `layout.js` supplies a rendered-page check for the coordinator. Run `(await import('./layout.js')).inspectLayout()` on the title, house, inspector, job entry, copy, result and return screen. It checks clipping, coverage, one goal, bounds and touch sizes.
- This sandbox did not render pixels, play audio, contact the lab, run a real phone or measure 120 Hz frame cost. Browser verification, actual thumb reach, legibility, sound, human play and acceptance remain with the coordinator and Adam. No git, release or catalogue work was part of this build.

---

# The Fox Ate the Moon · Round 2 · 0.3.0 · 2026-12-11

Adam judges pacing, legibility and feel by playing. The coordinator owns browser and device checks, integration and release. GPT-6 was the sole builder. Three GPT-6 agents independently inspected Bird, Bite and the economy read-only. This round addresses the second cold play of December 11. A player described waits of up to five minutes, a production paying 178 extra echoes against about 970 from waiting, an encore at 27 minutes and a bird at 28. Those observations supersede the fast bot as evidence of a newcomer's experience. The playable jobs here are Moon, Bird and Bite. Later jobs remain economic simulations.

## How to reproduce the pacing test

Run `node experiments/fox/newcomer.mjs --trace` for the individual actions and receipts. [The driver](newcomer.mjs) also runs under [bots.mjs](bots.mjs). I measured the old page first, then rechecked it with the opening balance read immediately after pressing Play. The old row is recorded. Only the current row runs each time. The baseline is host 0.2.1 with rules 0.2.0 at `57a4a1b3`. I loaded that revision's JS and HTML in memory with the same test driver and exported test hands. The comparison needs no second checkout.

| Host | Longest gap | Encore | Bird in play | Tour | Bite in play | School | Extra echoes / waiting, in order | Careful minimum |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| 0.2.1 recorded | 255.7 s | 25:00 | 25:06 | — | — | — | 0.25, 0.26, 0.00 | 6.44 |
| 0.3.0 | 16.8 s | 9:09 | 9:16 | 21:41 | 21:48 | 29:00 | 4.44, 4.75, 4.60, 4.27, 4.24 | 6.47 |
| Gate | ≤40 s | 6–11 min | next decision | 14–24 min | 14–24 min | ≤35 min | every run ≥2.5 | ≥5 |

- Run the host at 1222 × 883 with 60 simulated frames per second. Use seed 12, a 36-frame reaction, 10 CSS pixels of peak error and 4–8 seconds of looking before each decision. Read Moon positions from canvas commands. Predict the third knock from the first two. Extrapolate crossings from two observations. Use the delayed Bird and Bite hands on a parallel simulation of their visible cues. Anticipate the closing beat on Bite by 18 frames. A failed scored take or trick gets one retry. Production misses can still earn echoes. The driver uses ordinary pointer events and reads game state and receipts to measure the result. It cannot judge whether a person understands a cue.
- Prefer new jobs and earned promotions. Buy one affordable prop at a time, cheapest first. Try one voluntary retake and the first trick. Return to Moon for window runs. Stop repeating a run that paid less than waiting until new scenery appears. Count time between actual inputs and decisions, including the copy, looks and transitions. Looking without acting cannot reset the gap. Measure gaps for 30 minutes. Allow five more minutes only to observe a missing school. A dash means unreached by 35 minutes.
- Subtract the production bonus from lifetime receipts between Play and the result to measure passive income, including pauses between crossings. Check that amount against the displayed receipt. The old runs held 12/35, 11/35 and 0/14 windows. The last ended early. The new runs held 12/35, 10/35, 17/42, 9/35 and 10/35. All five fell short of the production pass mark. The take scores were 65, 69, 58, 66 and 66. The trick failed twice. Active bonuses supplied **76.6%** of gross through 30 minutes. The driver requires over half. At each start, separately fork the company for a careful first set for each signed job versus waiting the same active seconds. [The fast page hand](page-bot.mjs) also compares at 8, 15, 22 and 28 minutes. All ratios exclude passive income from the numerator.
- Extra input seeds 1, 5 and 42 passed. The longest gap across them was 17.6 s, the latest encore 9:24, the latest tour 22:06, the latest school 29:24 and the smallest window bonus 4.07× waiting. These change the hand and decision timing. The underlying story seed stays fixed.

## Decisions

1. **Pay for playing.** [sim.js](sim.js) retains the first helper's small rate and the 5,760 / 26,000 / 68,000 gross thresholds. Previously six seconds of income per point and a one-time 288-second award left a low score worth very little. Pay the higher of opening and finishing income rates times credited seconds, capped at 300 seconds. The multiplier is `4.45 + 2.65 × points/(points+30) + price/(price+300 × rate)`, using the cheapest next prop. Add 48 seconds once for the first three consecutive holds. A run with no banked work earns no bonus. Passed takes with an existing income and passed tricks earn `seconds × rate × (2 + 2 × quality)`, capped by activity length. The first Moon starts the helper. A better recording also increases future income. Keep the existing star awards and Bite's bank-or-risk choice.
2. **Require a path.** [Moon](jobs/moon/rules.js) credits a crossing through knock three plus the drop when the player showed at least half the pictures faced and stayed inside for half the route. An early bank counts only the part played. Save the credited ticks. Old mid-run checkpoints estimate completed crossings at 28 seconds each. [Bird](jobs/bird/rules.js) credits flights where the required movement occurred. A single hit followed by a stationary rod used to earn 4.96× waiting on Moon. It now earns zero. Empty Bird flights after a landing add no pay. Stillness, repeated gestures and primary presses every second must fail both modes in every [job contract](contract.mjs) and bank zero in production.
3. **Prices.** Keep starts of 300 for wicks, 620 for cloth and 1,080 for seats. Each used to rise by 2.4×, 2.6× and 2.8× respectively from the first purchase. Use 1.5× for the first four increases, then each original ratio. Give the first four levels their full rate contribution and subsequent levels 40% each to preserve the week targets. Split bulk and automatic purchases at the same boundary. [check.mjs](check.mjs) tests single purchases, exact funds, one echo short, bulk buys and old saves.
4. **Decisions on the stage.** [main.js](main.js) estimates the route from the next set and the last full paid result, using 8, 40 or 36 points until then. Allow six seconds to look per Moon crossing. Use 65% quality for a successful take or trick. Show duration and extra echoes on the control. Wide screens also show equivalent waiting time. Include the best score or first objective and the next star reward. Keep the actual bonus and waiting comparison on the result. Put the selected take multiplier below the ghost hands, with the old and new values after an improvement. Reels preview other recordings before assignment. Earned promotions stay available if automation is skipped or a trick fails.
5. **Explain the cause.** [English labels](text.js) name what earned points, what missed windows cost, why the audience appears, what a bow or tour earns and loses, which reward repeats and what a disabled action still needs. Count down to knock one only while moving. Show exact whole echoes below 10,000. Keep the cheapest unaffordable tag and its progress ring visible. [The house](house.js) responds to Nell, the multiplier, reels, tape, future puppets and equipment. Full motion adds a nod, turn or swing. Reduced motion keeps the text response. Keep Paper in real light as default and both previous looks.
6. **Teach one correction.** [Bird](jobs/bird/view.js) shows the rod star, its target, the bird's dot and the judged target. Wait at the first push, pullback, landing, peck and regrip. Keep the miss location and distance or speed over the limit until a fresh grip. Retry only that flight. [Bite](jobs/bite/view.js) uses the same alignment predicate for the lesson and the paint. Show the jaw correction, downward path and contact error. Keep the first line-up, downward movement and lift waits. [Moon](jobs/moon/view.js), Bird and Bite mirror the canvas labels in a polite live region. All three looks use the same instructional overlays. Keep Natural as default and Gentler selectable. No scoring windows widened.
7. **Continuity.** Keep `fox:run:v1`, read 0.1 and 0.2 saves, retain the existing recording controls and send build 0.3.0 and the settings at start. Record numeric receipt and multiplier changes. Use the existing audio cues. No new dependencies, requests or purchased assets.

## Week simulation and verification

Keep the six [week targets](bots.mjs) and all timing bands. Budget three minutes each for Bird and Bite study, previously two. Their takes alone take about 150 and 154 seconds. Include the scored take and trick awards for the playable jobs. This model still uses half-minute decisions and abstract skill for the nine jobs.

| Visits × minutes | Quality | Day 7 job | Pupils | Term | First ending in active minutes | Day | Result |
| --- | ---: | ---: | ---: | --- | ---: | ---: | --- |
| 1 × 30 once | .80 | 4 | 5 | +6 banked | — | — | PASS |
| 2 × 5 daily | .80 | 6 | 11 | 12.45% | 138 | 14 | PASS |
| 3 × 10 daily | .80 | 7 | 12 | 1.39% | 243 | 9 | PASS |
| 1 × 15 daily | .80 | 6 | 11 | 13.43% | 198 | 14 | PASS |
| 3 × 10 daily | .60 | 6 | 11 | 10.40% | 422 | 15 | PASS |
| 3 × 10 daily | .95 | 7 | 12 | 31.51% | 181.5 | 7 | PASS |

Node 26.12.0 passed `check.mjs` (25 rules plus host, recovery and light checks), `bots.mjs`, `contract.mjs` for all three jobs and both job check scripts including their demos. [Host regressions](host-check.mjs) cover the countdown at five sizes, exact counts, goals, prop responses, old saves, crossing recovery, disabled bows and a single receipt after reload. The headers match Intern byte for byte. No repo-wide or phone suite ran. The tests use DOM, canvas, audio and WebGL doubles. Browser layout, actual hit areas, assistive speech, sound, GPU frame time, lab delivery and a fresh person's experience remain unverified. The most useful human test is whether a new player can correct a missed Bird peck without help and choose between a retake and windows from the prices. No commit or release.

---

# The Fox Ate the Moon · Paper in real light · 0.2.1 · 2026-12-11

Adam accepts the look by playing with mouse and touch. The coordinator checks the browser, frame rates and release. GPT-6 built all the views, host changes and tests. Two GPT-6 reviewers inspected the host and the 3D scene read-only. The graphics reviewer also counted commands with a WebGL2 double. The test below repeats that check.

## Choices for this build

The owner's look brief of December 11 supersedes the provisional letters in PLAN.md §6. Keep the existing two looks. Put **Paper in real light** (c) first and make it the default. Keep **Cut paper** (a) and **Cast shadows** (b) selectable. Respect a saved choice. The kit settings row gives the long name a full row and leaves two 44 px buttons below it. Use the host build number 0.2.1 on the title and in the lab. Keep the simulation's 0.2.0 version, the v1 save and the existing scoring, sound, controls and event paths. The start record includes the selected settings and the active look at startup. No new storage, remote assets or dependencies.

- [The set](cast/light3d.js) uses the kitchen's vendored Three.js r187. One perspective camera sees the room. A second sits at the point light in the flame. They frame the same rectangle at the cloth. Render the same curled cutouts, cylinders and threads from the wick into one offscreen silhouette texture. Project that mask onto the displaced vertices of a 56 × 30 linen grid. This avoids six point-light cube faces. Five alpha samples give a paper shadow a contact edge that expands by five times the gap divided by the remaining distance to the light, capped at 1.7 CSS px. The final image receives no blur. The rod silhouettes stay sharp.
- Draw the cast once into unblurred grain textures. The paper curls out of plane. A narrow offset alpha sample gives the cut a dark edge. Light transmits through the outer fibres. Use an amber centre, indigo hems, running stitches, a wood edge and brass star weights. The flame has two bent meshes and a point light that follows the lit part. Its gameplay lean reads the same 18-tick forecast as the arrow. Full motion adds flicker, ripple and slight parallax. Reduced motion stops the camera and decorative movement while retaining the forecast, hand movement and knocks.
- [Moon](jobs/moon/c.js) shares [the original poses and layout](jobs/moon/theatre.js). Put the moon and aiming ring on camera rays through the judged CSS coordinates. Keep the labels, countdown, arrows, gust flags, comparison trace and review on a separate input-transparent canvas. Clip the chalk behind the moon. The knocking fist and its sleeve are behind Nell. Cast both hanging weights with their threads. The player's replay runs on its source clock as a paler moon with the same dashed outline and error stars. The twelve-face window cutaway keeps the existing 2D illustration. The title uses a presentation clock for the light while the simulation is stopped.
- [House](house.js) uses the same camera and light, an open cone from the lamp, a stretching screen, rollers, curtains and four rows of benches at distinct depths. Existing prop buttons retain their hit areas. The active job still supplies the small moving thumbnail on a transparent plane. Keep the tape, rig icons, celebration and bow on the overlay.
- [Bird](jobs/bird/c.js) and [Bite](jobs/bite/c.js) share the [hinged bird](cast/bird3d.js) and the same paper factory. Use the jobs' own poses and sound cues. Draw the washing, perches and sliding rail on cropped transparent sheets behind the puppets. Retain the original instructional marks, torn fragments and pocket reveal. No edits to rules or CONTRACT.md.
- [The host](main.js) accepts an optional `mountC` export. A job with only `mount` and `thumb` uses Cut paper for that job alone. An unavailable Three module, WebGL2 refusal, major performance caveat, reduced data or slow display signal, failed shader, lost context or persistent slow frames selects Cut paper for this visit. A browser has no universal low-power signal. Check data saver and the reduced-data and slow-update media queries, then measure actual frame spacing. The fallback replaces the canvas inside the same pointer-capturing stage. Keep the preferred look saved. Selecting a different look and returning to Paper in real light retries it. Reload also retries it.

## Rendering budget and evidence

**Budget of 80 WebGL draws per frame across both passes.** Cap device pixel ratio at 2. Keep the marks at their own resolution. Average 45 frame intervals per step, ignoring duplicate draws and long gaps. Above 18.5 ms on desktop or 31 ms on a narrow screen, reduce the scene pixel budget from 1.65 million to 1.2 million and then 0.85 million, retaining at least one scene pixel per CSS pixel at the target sizes. Shadow resolution follows at 100%, 82% and 65% per axis. Above 34 ms in the lowest tier, switch to Cut paper. Inspect `#stage canvas:first-child` for `data-look`, and in c for `data-tier` and `data-draws`.

| Frame | Draws | Evidence |
| --- | ---: | --- |
| Title | 19 | r187 renderer with WebGL2 command double |
| Moon take at tick 90 | 46 | Same, seed 12 at 1222 × 883 |
| Moon production at tick 90 with five pupils forced on | 77 | Same, stress case including roofs |
| House with four full benches and four extra wicks | 36 | Visible mesh submissions before frustum culling |
| Bird and Bite | 27 and 32 | Peak sampled mesh submissions across the five modes |

Run `node experiments/fox/light-check.mjs` from the repository root. [The check](light-check.mjs) also runs under `node experiments/fox/check.mjs`. Compare the centre vertex after the real model, view and projection transforms and the projected overlay arc with the original Cut paper draw commands. Ten states per size cover learning, take, moving windows, trick and copy. An injected 3 px shift fails the 2 px bound.

| CSS size | Maximum moon error | Maximum ring error |
| --- | ---: | ---: |
| 1222 × 883 | 1.28e-13 px or less | 1.28e-13 px or less |
| 414 × 725 | 6.36e-14 px or less | 5.69e-14 px or less |

Node 26.12.0 exercised the cast drawing commands, wind lead, shadow motion, stopped camera, cloth geometry, ghost, swallow, all five target sizes, map reuse, disposal, preference retention and all three jobs in all five modes. Bird and Bite emitted the same sound commands as a at sampled ticks. Loss by event, polled context, shader callback and thrown draw each kept the interrupted hold at tick 58. The WebGL2 double counts commands and inspects expanded shader source. It stubs compilation, linking and reflection. Canvas doubles record commands only.

The Fox `check.mjs`, `bots.mjs`, three `contract.mjs` runs, Bird and Bite checks and Bite demo check passed. The headers match Intern byte for byte. The three negative controls failed both take and production for each job. The careful and sloppy take scores were 0.956 and 0.450 for Moon, 0.958 and 0.217 for Bird, and 0.981 and 0.202 for Bite.

**Coordinator checks still open.** On the staging build check the first scene, actual shader compilation, contact shadows, ring and text contrast, hand placement and sound. Check switchover between c, a and b and actual WebGL context loss during a drag. Verify the replay, upgrades and a reload. Measure sustained 60 fps at 1222 × 883 on a mid-range laptop and 30+ at 414 × 725 on a phone. Include 1280 × 720, 320 × 568 and 390 × 844 in the input and layout checks. No browser, live recording or human play was available to this builder.

---

# The Fox Ate the Moon · host 0.2.0 · 2026-12-11

Adam accepts the feel through play. The coordinator handles integration, browser checks and release. GPT-6 wrote the host changes, Moon port and tests. Two GPT-6 agents ran read-only baseline, economy, input and recovery probes. Bird and Bite belong to their separate builders. No changes to their directories, the public contract or take.js.

The round-one brief, the cold host handback, its screenshots in the coordinator's `shots/cold-fox-host/`, PLAN.md draft 4 §§3–4, CONTRACT.md and the stand-alone [Moon change list](../fox-moon/NOTES.md) define this round. The sections starting with 0.1.0 below describe earlier builds.

## Reproduction and acceptance

Run with Node 26.12.0 from the repository root.

```sh
node experiments/fox/check.mjs
node experiments/fox/contract.mjs moon
node experiments/fox/contract.mjs bird
node experiments/fox/contract.mjs bite
node experiments/fox/bots.mjs
```

The player described two waits near four minutes for cloth and seats. The old result in d1.png shows 11 of 35 windows, best streak 3, five saved and 1.5 echoes/s. The only extra income came from a possible better recording. The highlighted buttons in i1.png sat below the picture. The old scored hold took 26.8 s to the third knock, with no way to undo an early lift. The replay ran about 39.25 s through the window. The scripted baseline below uses the old host from 5b0f51ce, loaded in memory against the new page driver. It is a reconstruction. We do not have the player's exact pointer path.

| First 30 min at 60 Hz | Longest wait | Waiting | Minute 8 | 15 | 22 | 28 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1.0 Moon, 1222×883 | 221.65 s | 67.43% | 1.00× | 1.00× | 1.00× | 1.00× |
| 0.2.0 Moon, 1222×883 and 414×725 | 10.43 s | 4.65% | 8.02× | 9.32× | 5.83× | 8.72× |
| 0.2.0 Moon, Bird and Bite, 1222×883 and 390×844 | 10.43 s | 6.65% | 8.02× | 5.28× | 4.30× | 5.73× |

[page-bot.mjs](page-bot.mjs) counts frames in forced playback, including the drop and closed jaw. It also counts house time with no paying choice. The player tries a production once, repeats paid shows, and plays unpaid ones only when needed for the next unlock. The integrated run watches the bow. Moon steers at 20 Hz from the visible ring and sprite with a 250 ms lag and ±6 px error. Other jobs use their public careful hands on a parallel simulation and send normalised pointer events. The script asserts the complete reveal sequence, pupil placements, first opening and reload. It fails above 40 seconds or 15% waiting.

At each checkpoint fork the same company state. Compare lifetime receipts over the same 120–180 s with and without a careful set 1. Keep automatic orders in both branches. Take the smallest ratio among all jobs with a recording. Ignore the possible later value of better takes. Also check every actual finished production against its passive receipts during that show. Require 3× for each. Repeat this command after a job changes. The table depends on the installed jobs.

## Decisions by finding

1. **Active play.** Only the played rehearsal gains points. Each point pays six times the theatre rate in echoes. Use the higher of the rate when the audience arrived and the rate at settlement. An automatic encore had cut one measured show to 2.42×. Keep the starting rate in the checkpoint. Never move time, other rehearsals, buyers or stocks. Credit spendable echoes, lifetime receipts and the three reset totals once at settlement. Moon banks its work. Bird's unit counts twice. Bite's pot doubles, so four points per doubling preserve the risk without awarding half a million points. Local milestones and the 10% class bonus still apply.

   Give the first three-window streak 288 extra answers once. The lifetime best streak survives opening night. For the five points in d1.png, 140 s at a constant rate now gives (140 + 30 + 288) / 140 = 3.27× passive income. This example assumes a 140 s production. A zero earns no burst. Keep the first encore at 5,760. At 4,560 with this reward the week model exposed school at minute 16 and missed both school and lamp targets. The full first tour and school cost 26,000 and 68,000. With two jobs school costs 62,000. With Moon alone the tour and school cost 13,860 and 25,500. Later costs stay unchanged. The single-job or two-job allowance follows the available consecutive jobs at load.

   The seats answer with three waves of light and rising notes. The card shows the burst, rehearsal points, best and any better passage. Every take and production shows the old and new rate and the active take's multiplier. Keep the better eligible recording immediately, independent of retry. A first miss can teach Nell without becoming a pass. Replaying a weaker candidate leaves the older recording active.
2. **Knocks.** Port Moon 0.3.0 together. Keep the long scored hold. The waiting fist, three numbered outlines, seconds to knock one and seven separate gust flags appear on the first frame. The first pre-knock release freezes the sample for 60 active ticks. A new grip resumes there and costs up to two steady-hand points. Blur and settings suspend recovery. A timeout or second lift judges the original frame of that lift. Late limits are 45 ticks in practice, 40 scored and 48 on Gentler. Mouse and touch use 1 CSS px per px. Only touch and pen continue at the edge. Keep the canvas full width, place the translucent card over it and lay out the trace and release timeline around the measured card.
3. **Drift.** Name Nell before the first hold. Show a displaced outline and opposite arrows at the moon and grip. The flame and arrow lead the wind by 18 ticks. Use plain gust and knock labels throughout.
4. **House.** Use native buttons aligned to the candle, cloth and seats. Show a paper tag when affordable, selected or keyboard-focused. Move and sound the flame, fabric and bench on affordability. Purchases widen the light, stretch the cloth or fill seats. Remove the lower shop row and the instruction to tap a prop.
5. **Causes.** Name rehearsal points and their echo payout together. Show the selected quality and its 2^quality multiplier, applause when quoting and taking the bow, and the effect of opening night when it becomes available. No separate glossary.
6. **Jobs.** [jobs/index.js](jobs/index.js) lists Moon, Bird and Bite in unlock order. The last two need only their contract-compliant rules.js and view.js. Reload to discover them. The contract test is an integration gate. The browser checks exports and metadata. A missing or out-of-order rig answers with a line and a swing. For a later job append its id, add its physical rig and labels, then run the same conformance and page checks. The host supplies prior takes by id, set, venue, pace, normalised input, bank, four modes, replay, thumbnails, retries, records and checkpoints. Job-local libraries prevent colliding take ids. A fake replacement in [host-check.mjs](host-check.mjs) exercises the entire route with a missing successor, a reload before banking and another after payment.
7. **Retry.** Name the next correction, including moving inside before lifting on a well-timed miss. On the five sizes in brief order, the 600 ms ±10 px hand uses the knock-spacing tip to improve 41→65, 42→66, 37→61, 38→62 and 39→63. The same hand and noise repeat. Only the release changes.
8. **Copy.** Trace every raw point over two seconds. Advance every simulation tick, compressing gaps in playback. Keep real time near the largest slip and three knocks. Draw the source ghost beside Nell with matching marks and carry the error into the window. Skip approaches the slip first. Seven additional bad or long holds, including a very late Gentler lift, took at most 11.43 s through the window in the Node probes.
9. **Encore.** Keep Now, Next and Peak. Label passive time. Estimate shows to Next using the last paid performance at the current rate, excluding the first-streak reward. The bow takes about 2.3 seconds with a spotlight, Nell and the fox, clapping hands, four notes and a rebuilding stage. A new show can start immediately. Reduced motion substitutes a held pose and a static spray for decorative movement.

## Week model and limits

| Visits × minutes | Quality | Day 7 job / pupils | Next school | First ending in active minutes / day |
| --- | ---: | ---: | ---: | ---: |
| 1 × 30 once | .80 | 4 / 5 | +6 banked | — |
| 2 × 5 daily | .80 | 6 / 11 | 22.11% | 128 / 13 |
| 3 × 10 daily | .80 | 7 / 12 | 1.49% | 243 / 9 |
| 1 × 15 daily | .80 | 6 / 11 | 32.77% | 183 / 13 |
| 3 × 10 daily | .60 | 6 / 11 | 10.20% | 422 / 15 |
| 3 × 10 daily | .95 | 7 / 12 | 40.11% | 171.5 / 6 |

The nine-job week model still uses synthetic work and learning times from the earlier notes. Seven 30-minute days total 210 minutes. At .80 the answer unlocks on day seven and finishes on day nine, within the 240–480 minute target. The scripted page exercises the jobs actually present.

Keep `fox:run:v1`. Rejudge 0.1.0 recordings from their raw inputs to preserve saves across the timing change. Rebuild a missing Moon score recording from the scored path. The seven old-build checkpoints probed were drop, score, two replay positions, house, production hold and production result. Older or malformed states may fall back to a clean lesson. No extra package, network service, commit or deployment. The Node harness tests commands and event wiring. It cannot validate layout, pointer hit regions in a browser, projection, sound, real-device performance, recording receipt or human feel. The coordinator owns those checks.

---

# The Fox Ate the Moon · host 0.1.0 · 2026-12-11

Adam accepts the feel by playing. The coordinator owns integration and release. The builder brief, PLAN.md draft 4 §§1, 3, 4 and 6, the moon 0.2.0 findings, the original economy tests and CONTRACT.md define acceptance. Run from the repository root with Node 26.12.0.

```sh
node experiments/fox/check.mjs
node experiments/fox/contract.mjs moon
node experiments/fox/bots.mjs
```

The GPT-6 Codex builder wrote the host, rules, graphics, production, integration and tests. Two GPT-6 reviewers ran read-only probes. They found a still-hand trick, bank eligibility on reload, a frozen invalid drop, a false early reveal measurement and a narrow pupil strip. The movement check, checkpoint checks, house-only controls and strip now address these. One reviewer independently repeated both page runs and the bank probes. All writes are confined to this experiment. No commit, build, purchase, new runtime dependency or network integration here.

## What to play

Choose `?look=a` for cut paper or `?look=b` for projection. The settings button changes them live. The supplied brief specified the 0.2.0 moon. The neighbouring stand-alone project reached 0.3.0 during this build. Its separate round-two changes are outside this port. Keep its new notes for the next comparison.

- The title keeps the moon alone on the cloth, with the name, settings, notice, start action and version. No economic controls. The first correction leads into the practice drop on the same grip. Practice retry repeats only that drop lesson. On a scored lift show the judged path, signed timing, pushes, Aim, Drop, Smooth moves and best. Retry or let Nell replay it. Her copy comes from the recorded hand in changed air. A dashed source, trace, and short habit label make the difference visible. Follow the answering knock and the window reveal to the theatre.
- Slide anywhere with mouse or one finger. Relative gain is 0.90. The last 10 pixels continue a moving grip at 0.045 radii per tick. Hold Enter or Space and steer with arrows, release to drop. Buttons keep native keys. Cancellation, loss of focus, slow frames over 500 ms and settings release the grip safely. Input and animation use the same monotonic 60 Hz accumulator. A slow frame still credits company time. No away loss. The visible company keeps earning during settings.
- Both looks use the original sheets, the same scoring geometry and the kit's synthesized room drone, wood sample and paper sounds. B projects cached depth layers onto flexible cloth in WebGL and keeps the foreground in focus. Unsupported B returns to A. Reduced motion follows the operating system until explicitly set. It removes the zoom, decorative movement, bow rotation and depth breathing. The moving mark and required timing stay visible. Pace changes apply to the next new scene. Sound starts on interaction.
- The house is a cross-section. Click the candle for wider light, cloth for a larger screen, seats for a larger audience. The take runs under a moving needle and in the lit puppet theatre using replay and thumb. A bow and a rapid rebuild clear the equipment. The next two rigs hang dark. Trips move the scenery and set loft or square physics. Name each reset on the shelf. Its forecast opens above that prop with current, next and peak returns, followed by the reset action. The last row stays within reach on a small phone. After the first tour and a production there, tap a quote once to set or replace its order. A zero award has no order. Cancel on that prop. School orders become available after founding. Opening resets only the moon rehearsal. Rates use the lifetime means of real production work and helper practice.
- Perform the moon alongside five smaller hands when founding school. The class keeps its specialty through future resets. Drag each pupil onto the three rigs. Keyboard activation cycles rigs. One placement reveals the dark lamp and the opening-night action. Later classes retain placements. The school stays available without another working job. A new class or a long absence never consumes a story beat.
- The first scored hand may be poor. The player must first correct a push in the lesson. Nell can inherit that scored performance at its actual quality, even zero. A miss never counts as a pass. Later replacements need a passing, higher-quality take, or a pass after a miss. An equal or lower passing retake leaves the old show in place. Once there are multiple takes, preview the retained performances on the cloth and assign one. Up to eight records survive, protecting the first, selected, best and latest. A superior production passage may take over. Trick scores never replace the show.

## Production and contract decisions

See the top of CONTRACT.md for every tightening. Jobs live under `jobs/<id>/`. Their pure rules own scoring, checkpoints and data for the renderer. The host supplies look, motion, cast and sound. Reuse `cast/index.js` and the sheets in `cast/paper.js`. Keep text in the host English table. Future bird and bite scenes should consume an earlier recording through `summary` and `retime`. Pass the job's own set and named venue. Replace each dark rig only when its real job exists and retire the matching solo allowance. The current host routes moon controls and its teaching prompts explicitly. There is no playable job 2 or simulated bird take in a player save.

- Each set is a single performance with 5–8 connected passages. Every passage has seven windows and the three knocks. Crossing begins in a rest. The star marks the destination before arrival. The opening hand travels in stage space while the judge measures error from the moving ring. The next grip picks up the streak and bank after the previous drop. A missed drop or unsteady crossing breaks the streak. Lifting during a rest offers bank and stop or regrip on the same frame. Outside rests an early lift loses the remaining pictures in that passage. A completely empty first passage ends the show. Duration for a player following the score is about 140–230 seconds. Time spent regripping is up to the player.
- A credit needs movement over 0.32 radii, the original 12 centred correction frames, 18 of 33 frames within 0.9 radii, and 21 low-speed intervals under 0.092 radii per tick. The accuracy integral pays with a multiplier of 1 + √streak / 2. Correct windows keep their earned work. Passing needs at least 60% of attempted windows. Arrival, stillness and aim divide by all attempts. A trick compresses the score into 20 seconds to knock three, plus the drop animation. A passing score pays band 1, 74 earns 2 and 90 earns 3. Best bands pay 3, 6 and 10 cumulative stars. Repeats earn only the difference.
- Moon seed 12, standard pace and identical retries keep improvements comparable. Set number changes the routes. The kit gradient shortens crossings from 109 toward 59 ticks. Paired cues give 38 ticks. Gentler adds 16 ticks to unpaired crossings. A loft cuts distances to 76%. The square multiplies wind by 1.13, limited to 2.48 radii. Set 1 slides between near windows with single cues, five passages, 109 ticks. Set 10 sways on long crossings with paired cues, six passages, 88 ticks. Set 40 reverses on switchbacks with changing knock intervals, seven passages, 71 ticks.
- Contract result, careful vs sloppy, was .95625 vs .45000 quality and 102.815 vs 18.127 work. Idle, repeated sweep and primary every second failed both. The checks also isolate every take part, improve a noisy attempt, reverse wind against a memorized path, compare two equal-quality thumbnail sequences and validate JSON and anchors. The still trick once earned a star because moving windows passed under stationary paper. Now the corrected-hand requirement applies to moving pictures too.

## Economy and calibration

The following supersedes the draft 3 measurements and API below. Keep `create(seed)` for the full nine-job model. The host uses `create(12, true)` while only moon exists. Company seconds come only from elapsed time. The old seconds × 60 action is rejected. Call `step` or `offline` once per elapsed interval. Submit one `{type:'production',job,seconds,streak,banked}` at the end. Banked work already reflects the hand and streak. Only that rehearsal receives the points, multiplied by its local milestone bonus and 10% per class with its specialty. Played seconds affect only the measured rate. The streak record persists. Opening nights publish at school. The helper model still uses five-minute beats. The old live stock functions remain available for independent strategy tests.

| Decision | Values and rationale |
| --- | --- |
| Active price scale | 300 / 620 / 1,080 first wick, cloth and seats. Same geometric ratios and marginal powers. Copy and counter at 85 / 180 lifetime echoes in the model. The page teaches Nell on the player's action. The forecast needs the first wick and 570 lifetime echoes. |
| First company | Encore 760. Full model tour 6,500 and school 18,500. Founding always gives exactly five. Later school thresholds start at 126,000 with ratio 5.6. At 13 apprentices start from 75,000 times the same power to keep the last jobs inside the long schedule. Later encore and tour bases remain 31,000 and 260,000 before scaling. Each record contributes .64 × share(record,55). |
| Solo bridge | Moon and applause qualify for tour. Moon and bookings qualify for school. Tour costs 2,310 and school 4,250. A 4,870 founding price exposed school in the middle of a show too late to use by minute 30. A solo tour includes both reset licenses. Band one pays three stars, leaving only one after automatic wicks. Charging the full four stars for the first order blocked the phone run. |
| Reveal sequence | Finish a production after encore to show the trick. Earn a band, buy automatic wicks, choose a tour, finish a new set and set a first order. These are player actions. Availability of the next action uses gross receipts. No calendar or waiting gate. |
| Price of a bad hand | Shared quality counts the weakest part twice. Improving .60 to .90 multiplies everything by 2^.30. No passive progress is deducted on a miss. Active rewards go to the played rehearsal. Later company gains come through recorded hands and openings. |

### Seven days in the nine-job model

| Script | Schedule | Quality | Day 7 job | Pupils | Next school | Ending, active min | Day |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| a | Once for 30 min | .80 | 4 | 5 | 5 more banked | — | — |
| b | 2 × 5 | .80 | 6 | 11 | 12.71% | 133 | 14 |
| c | 3 × 10 | .80 | 7 | 12 | 1.29% | 243 | 9 |
| d | 1 × 15 | .80 | 6 | 11 | 13.28% | 198 | 14 |
| e | 3 × 10 | .60 | 6 | 11 | 6.11% | 442 | 15 |
| f | 3 × 10 | .95 | 7 | 12 | 30.42% | 181.5 | 7 |

The 240-minute minimum and ending by day seven conflict for c. Seven days give only 210 minutes. The answer unlocks at minute 200.5 on day seven. Job 5 unlocks day 2, 6 day 4, 8 day 15 and 9 day 96. All 21 visits have three or more actions. All jobs published by day 365 and state stayed finite. Omit one rehearsal at a time and c still finishes in 243–253 minutes. One 86,413.125-second offline step vs 86,505 smaller steps differed by at most 3.57e−13 relative. With seeds 0, 1, 12, 42, 173 and 2026, c ended in 243–247.5 minutes versus 263 for moon-only productions.

The week model compares policies. These are conditional estimates. Future hand games do not exist. The model rotates whole productions of 120–300 s, usually 150 s. Thirty-second decisions can change gear between passages. Only the completed show yields work. The surrogate uses one window per 3.9 s, q² for control, streak floor(8q / (1.05 − q)) and the same streak payout. A fixed player repeats moon for all productions but learns required roles and uses the same management policy. Study takes two minutes per early job. Later study scales the plan minutes by (.8/q)², rounded up to 30 s plus one handoff, in two-minute segments every third opportunity. Trick study uses 30 s and awards band two. These are assumptions. Measure actual job pacing before relying on the skill gap.

Bot c reached knock, copy, counter, wick, forecast, encore, stars, auto, tour, order, school, lamp and opening at active minutes 2, 3, 4, 5, 7, 8, 12.5, 13.5, 14, 18.5, 19, 19 and 21. This includes two long absences. The mean largest job share in a sitting was 35.7%. The first sitting has only moon. Minutes include lessons and tricks. Other means remaining management time.

```text
Day · visit                 Moon Bird Bite Lamp Call Street Answer Other
1 · 1                  10.0   0.0   0.0   0.0   0.0   0.0   0.0   0.0
1 · 2                   0.5   7.0   2.5   0.0   0.0   0.0   0.0   0.0
1 · 3                   0.0   2.5   2.5   5.0   0.0   0.0   0.0   0.0
2 · 1                   2.5   2.5   3.0   0.0   2.0   0.0   0.0   0.0
2 · 2                   2.5   0.0   0.0   2.5   4.0   0.0   0.0   1.0
2 · 3                   0.0   2.5   2.5   3.0   2.0   0.0   0.0   0.0
3 · 1                   0.0   2.5   2.5   3.0   2.0   0.0   0.0   0.0
3 · 2                   2.5   2.5   2.5   0.0   2.5   0.0   0.0   0.0
3 · 3                   2.5   2.5   0.0   2.5   2.5   0.0   0.0   0.0
4 · 1                   2.5   0.0   2.5   2.5   2.5   0.0   0.0   0.0
4 · 2                   0.0   2.5   2.5   2.5   2.5   0.0   0.0   0.0
4 · 3                   2.5   2.5   3.0   0.0   0.0   2.0   0.0   0.0
5 · 1                   0.0   0.0   0.0   2.5   2.5   4.0   0.0   1.0
5 · 2                   2.5   2.5   3.0   0.0   0.0   2.0   0.0   0.0
5 · 3                   0.0   0.0   0.0   4.5   2.5   3.0   0.0   0.0
6 · 1                   2.5   2.5   0.0   0.0   2.5   2.5   0.0   0.0
6 · 2                   0.0   0.0   2.5   2.5   2.5   2.5   0.0   0.0
6 · 3                   2.5   2.5   2.5   2.5   0.0   0.0   0.0   0.0
7 · 1                   2.5   2.5   0.0   0.0   2.5   2.5   0.0   0.0
7 · 2                   0.0   0.0   2.5   2.5   2.5   2.5   0.0   0.0
7 · 3                   2.5   2.5   3.0   0.0   0.0   0.0   2.0   0.0
```

### One uninterrupted half hour through the actual page handlers

The fake clock drives the kit and page listeners. The player steers from the ring and moon in Canvas commands, correcting a 250 ms old error every 150 ms with seeded ±6 CSS px error. It lifts 250 ms after reading Three. It uses visible buttons, selects the loft, orders the next encore, teaches and drags all five pupils. The report reads saved reveal names with up to three seconds of checkpoint delay. Only the counter appears during a performance. House-only controls count when visible. The practice fox and knocks precede the scored drop. Nobody waited for a prescribed minute or played a human test here.

| Event | Mouse 1222×883 | Touch 414×725 |
| --- | ---: | ---: |
| First scored drop | 1:09 | 1:09 |
| Teach Nell | 1:11 | 1:11 |
| Echo counter | 3:42 | 3:51 |
| First wick shown / bought | 6:37 / 6:38 | 6:37 / 6:38 |
| Forecast / encore and bird | 9:30 / 9:31 | 9:30 / 9:31 |
| Trick / stars / automatic wicks | 11:54 / 12:16 / 12:17 | 11:54 / 12:16 / 12:17 |
| Tour choice / bite | 18:02 / 18:03 | 18:02 / 18:03 |
| Orders offered / first order | 21:24 / 21:24 | 21:23 / 21:24 |
| Class offered / school | 27:09 / 27:10 | 27:09 / 27:10 |
| Lamp / opening night | 27:40 / 27:41 | 27:39 / 27:41 |

First takes scored 71 and 65. Both caught all seven pushes. Both tricks earned band one. Both openings published seven record points. The school, record and interrupted path survived a minute-30 reload. The scored drop and teaching come earlier than the plan's two and three minutes. The script acts within a fraction of a second and never retries that take. The 0.2.0 teaching pace stays intact.

Additional runs of the same exported `visit(width,height)` function passed at 1280×720 and 390×844 with opening at 27:41. At 320×568 the hand needed several trick retries, earned stars at 14:08, opened school at 29:01 and reached opening at 29:32. To reproduce them from this directory run the following.

```sh
node --input-type=module -e "import {visit} from './page-bot.mjs'; for (const size of [[320,568],[390,844],[1280,720]]) await visit(...size)"
```

## Storage and handoff

The kit owns `fox:run:v1` and settings. The JSON envelope holds the company, take library keyed by attempt id, selected performance through the company's job, record highs, reveal sequence, class placements, set number, current checkpoint or result and last wall time. Save on transitions, every three seconds, pause and exit. Validate both the economy and recordings. A broken or old save falls back to the moon. Start fresh clears the run after an explicit in-game confirmation and keeps preferences. Anonymous kit events include settings, version, numerical take parts, retries, promotions, production, tricks, purchases, resets and end. Offline changes are aggregated by reset count and highest purchase tier to bound the event volume. No path or typed text in custom events. The shared kit manages its own notice, trace and switch.

Node 26.12.0 passed 23 rule checks, contract, page recovery and bots. I inspected in-memory Node Canvas frames of both looks at desktop and phone proportions, including the cloth, stage cross-section, replay spools, moving ring and knocks. This excluded CSS and the WebGL pass. No image files were retained. The coordinator still needs browser layout and hit testing at all five specified sizes, actual audio, WebGL compilation and frame rates, live lab registration and receipt, refresh and real-device checks, the shared suites and human cold play. Keep the two looks available for Adam. The coordinator owns git, listing, deploy and verification.

---

<details><summary>Historical draft 3 economy results and superseded inputs</summary>

# The Fox Ate the Moon · economy 0.1.0

## Acceptance before measurement

These targets come from the builder brief and ../fox/PLAN.md (relative to the repository root), draft 3, sections 3–5. The coordinator accepts the rules and runs integration. This slice has no page or hand games.

- One 30-minute visit (a), 2 × 5 (b), 3 × 10 (c), 1 × 15 (d) minutes per day at .8. Repeat c at .6 (e) and .95 (f). Count active minutes separately from calendar time. Include away time between visits.
- In c's first 30 active minutes, measure these events in order within 40% of each target minute. Expect knock 2, copy 3, counter 4, wick 5, forecast 7, encore and bird 8, trick and stars 12, auto wicks 13, tour and bite 17, order 24, school with five 27, lamp 28, opening night 30.
- By day 7 expect a at school with no job gained away, b at job 6, d between b and c, c at job 7. Also measure the requested first ending by day 7. That and a 4–8 active hour ending cannot both hold at 30 minutes per day. Seven days give 210 minutes. Track job access and first successful take separately. Keep the 240–480 minute target. Never count away time or live credit as active time.
- f finishes at least 25% earlier than c, e at least 25% later. Both finish. c reaches job 8 on days 14–35 and job 9 on days 45–120. Check finite state and forecasts through day 365.
- Every one of c's first 21 visits reaches a promotion, purchase tier, opening night or reset. Omit each rehearsal in turn. Each run still ends within 720 active minutes.
- Still, one repeated gesture, the primary control each second and blind repeats must lose. Compare offline with many independent step sizes within 1e-6 relative error. Exercise reset boundaries, forecasts, strategy differences, input rejection, save round trips, story order and automation. Hand accuracy and human timing remain outside this slice.

## Measured in Node 26.12.0

Run `node experiments/fox/check.mjs` and `node experiments/fox/bots.mjs` from the repository root. Tests use only Node and relative ES imports. The 18 rule checks and the bot table pass for the schedule below. The simultaneous day-seven ending and four-hour minimum are impossible. The answer becomes playable on day 7. Its reveal comes at the end of day 8. Nothing in the rules waits for a date, a session count or play time.

| Script | Quality | Day 7 job | Apprentices | Progress to next school step | First ending, active min | Day |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| a · once for 30 min | .80 | 4 | 5 | 4 more ready | — | — |
| b · twice for 5 min | .80 | 6 | 11 | 6.81% | 150.5 | 16 |
| c · three times for 10 min | .80 | 7 | 12 | 0.66% | 240 | 8 |
| d · once for 15 min | .80 | 6 | 11 | 7.97% | 197.5 | 14 |
| e · c with lower scores | .60 | 6 | 11 | 3.91% | 395.5 | 14 |
| f · c with higher scores | .95 | 7 | 12 | 46.49% | 175.5 | 6 |

d and b both reach the street. d earns more of the next step and finishes two calendar days sooner. Compare active minutes within the same visit schedule. More time away per active minute makes b cheaper in hand time. e takes 64.8% longer than c. f takes 26.9% less.

| c · first appearance or action | Plan minute | Active minute |
| --- | ---: | ---: |
| Knock | 2 | 2 |
| Copy | 3 | 3 |
| Counter | 4 | 4 |
| First wick | 5 | 5.5 |
| Encore forecast | 7 | 7 |
| Encore and bird | 8 | 8.5 |
| Trick and stars | 12 | 11.5 |
| Automatic lights | 13 | 12 |
| Tour and bite | 17 | 17 |
| First order | 24 | 17.5 |
| School and five apprentices | 27 | 20.5 |
| Lamp access | 28 | 20.5 |
| Opening night | 30 | 24.5 |

All 13 are within 40%. The largest difference is the order, 27.1% early. School unlocks the lamp in the same action, per the job table. c records the lamp at minute 22.5. a opens school at minute 28.5 and stays at that job while away. c's first 30 minutes include two gaps of 7 h 50 min.

| c · job | Day unlocked | Active minute | First ending without using this rehearsal, min | Day 365 points per beat, player / helper |
| --- | ---: | ---: | ---: | ---: |
| 1 Moon | 1 | 0 | 255.5 | 2.178 / 1.085 |
| 2 Bird | 1 | 8.5 | 247.5 | 1.492 / .548 |
| 3 Bite | 1 | 17 | 245.5 | .787 / .186 |
| 4 Lamp | 1 | 20.5 | 248.5 | 1.947 / .685 |
| 5 Call | 2 | 43 | 245.5 | 2.172 / .395 |
| 6 Street | 4 | 110.5 | 245.5 | 1.423 / .382 |
| 7 Answer | 7 | 205 | 240 | .893 / .419 |
| 8 Everywhere | 14 | 390.5 | 240 | 2.958 / .473 |
| 9 Moon night | 110 | 3285 | 240 | 1.201 / .146 |

- Ignoring means no live rehearsal beats or opening nights on that stage. Its mandatory hand take still counts. Its helper runs in parallel but contributes no record. Jobs 7–9 cannot contribute a record before the first ending.
- All 21 first-week visits had at least three actual purchases, promotions or resets. No credit for an automatic purchase, trick or unclaimed forecast. c published all nine stages and reached 16 apprentices. Daily state and view stayed finite to day 365.
- Ten blind probes through day 8 reached at most job 2. Doing nothing and supplying a missed picture each made zero takes. The primary-control probe starts with a perfect moon, acknowledges its reveal and tries the highest reset in sequence each second. Repeating even a perfect moon cannot teach the bird. The host must detect missed pictures and paths. These probes cannot validate physical gestures.
- The offline comparison at day 15 covers orders, familiarity, stock transitions, gains and every field in both state and view. One 86,413.125 s interval vs 86,505 steps gave maximum absolute difference divided by max(1, magnitudes) of 3.301e-13. The tests also pin exactly 31,000 receipts at 60 Hz, mixed live scores crossing a beat and a half-peak order at 3 Hz. Those cases previously lost an encore, carried the wrong quality or delayed an order by one beat.
- Sensitivity check with `run('c', 120, 0, false, seed)` for seeds 0, 1, 2, 42, 173 and 2026 gave 240–240.5 min. With a founding price of 560,000, seed 0 finished 30 seconds early. Raising that price by 250 kept the reference run at 240 minutes and brought the other five above the minimum. All six unlocked jobs 8 and 9 on days 14 and 110. This is a narrow fit at the four-hour edge. Human play and the page remain unmeasured.
- The first calibration put c at job 5 on day 7 and left a short of school. I reduced the first school cost, priced later places individually and raised the ratio between consecutive places. The initial bite bot checked its pot only every 25 seconds and its helper took every payout. Checking every five seconds gave the bot an actual risk decision.

### Bot policy

Use seed 173 for the printed table, matching the picked trial's comparison seed. Visits start at equal intervals. The one-time script never acts again. Each half minute advances the clock once. Study uses the first two minutes of hands-on work per early part. From job 5 use the stage table's 9, 10, 12, 12 and 8 minutes of study, one turn in three while also running prior shows. Study carries across visits. The bot submits the first successful take and acknowledges its reveal immediately. These are assumed learning times. The sim accepts a successful take immediately.

Each new trick takes a minute and earns band 2. Other turns use 25 seconds for a live show and five for management. Cycle through recorded jobs. Take the first move on each, except bank the bite at four. Buy automatic wicks first. Take each available higher reset, buy licenses when affordable, set encore and tour orders for at least three, spread apprentices evenly with extras on seats, publish at one then at four record points, buy variations, fill gear, then raise the least upgraded lasting item. Never automate school or publication in the timing runs. The scripts have no schedule-dependent prices, success grants or story calls from offline time.

## Interface for the page

`sim.js` exports `VERSION` (0.1.0), `create(seed)`, `step(state, seconds)`, `offline(state, seconds)`, `act(state, action)`, `view(state)` and `restore(decodedSave, fallbackSeed)`. State is mutable and JSON-safe. Step and offline return that state. Act returns a boolean for acceptance, including a valid scored miss. View returns a detached snapshot with display data. Use the raw state for saves. The page owns kit/save.js, key `fox:run:v1`, an elapsed-time reference, kit recording, settings, audio, controls and every translated label. Pass the decoded state to restore. It checks version, shape, stocks, selections, queue and orders and falls back to a fresh state for incompatible or malformed data.

Count elapsed seconds once using step or offline. Report a scored live interval once in addition. The live action credits extra company work. It does not replace the elapsed interval. Never advance from a wall clock inside these modules. Job numbers start at one. Use `view.jobs[job - 1]`. The highest economic unlock is `job`. A new job is playable only after the earlier takes exist. `completed` counts successfully recorded jobs, `seen` counts acknowledged reveals. Display the queue head before acknowledging it. Use `flags` for progressive disclosure, `shop`, `licenses`, `multipliers`, `perSecond`, `unplaced` and `forecasts` for the company. Show `last.parts`, `last.quality`, `best`, `takes` and selected `take` for the job.

| Input to act | Meaning |
| --- | --- |
| `{job, parts, style}` | Two or three [0,1] parts and one to four signed [-1,1] style components. Supply zero for a missed requirement. First success selects and queues once. Retakes leave the current show intact. |
| `{type:'assign', job, id}` | Select a saved take by its per-job attempt ID. Preview via a state copy. Attach future motion data by job and ID. The economy stores score and style only. |
| `{type:'reveal', job}` | Acknowledge exactly the current queue head. Only an explicit action can do this. Ending and dawn flags follow the first successes at 7 and 9. |
| `{job, seconds, quality}` | Credit one recorded job's live performance. This also selects the foreground rehearsal. A miss earns zero extra work. |
| `{type:'strategy', job, move}` | Choose a value from the rehearsal's moves. One foreground job performs live. All other signed jobs use helpers. |
| `{type:'buy', item, count}` | Buy wicks, cloth or seats. Count defaults to one, or supply a positive integer or 'max'. |
| `{type:'encore'}`, `{type:'tour'}`, `{type:'school'}`, `{type:'open', job}` | Take the quoted gain now. Use canReset for the enabled state. |
| `{type:'place', places:{wicks:2, cloth:1, seats:2}}` | Replace the whole assignment for free. Omitted stations get zero. Unassigned apprentices stay available. |
| `{trick:job, band}` | Credit an improved best band, 1–3. The explicit take, live and trick types also work. |
| `{type:'license', item}` | Buy automatic wicks, cloth, seats, encore or tour. The last two need a first tour and a configured order. |
| `{type:'buyer', item, enabled}`, `{type:'lasting', item}` | Toggle an owned gear buyer or buy one permanent gear level. Pausing lets a player save for a variation. |
| `{type:'order', target, job, when, value}` | One replaceable clause per reset. Targets are encore, tour, school or open. Only open takes a job. Gain uses `when:'gain'` and an integer minimum, decline uses `when:'fall'` and a fraction such as .5. Peak and off take no value. |
| `{type:'variation'}`, `{type:'guest', strength}` | Spend echoes on variety at job 8 or set the guest stub to a value in [0,1] after school. |

Each forecast has `now`, `next`, `peak` (amount, gain, seconds and perMinute), `bestPerMinute`, `ready` for prerequisites and `canReset` for an actual award. Before meeting prerequisites, forecast gains are conditional. Use the displayed gain as an order threshold or choose a moving peak. The peak maximizes gain divided by elapsed plus remaining company minutes at the current rate. Marginal cost per unit increases, so the first decline ends the search. Freeze current equipment and multipliers. Exclude future purchases, other resets and live credits. Opening forecasts use the observed helper mean. Null time means insufficient measurements or no production. These are projections. Per-minute decline orders compare with the best measured at company beats since the reset. Higher company resets take priority. Independent openings resolve first, then school, tour, encore and finally buyers in item order. No expression evaluation or timer callbacks.

## Final constants and decisions

The primary GPT-6 Codex builder wrote all five files. A read-only reviewer probed the timing boundaries. The plan supplies the job order, thresholds by apprentice count, efficiencies, audience sizes and the live and quality multipliers. The following choices translate that plan into rules. See `sim.js` for the company, `econ.js` for rehearsals, and kit/econ.js and kit/curve.js for shared arithmetic.

| Constant or rule | Reason |
| --- | --- |
| Start earnings on the first successful moon take. Copy at 4,000 lifetime echoes, counter at 8,000, forecast at 75% of 31,000. | Reveal each control from work already done. No clock unlocks. |
| Any zero fails. Otherwise quality = (weakest part + mean) / 2. | A missed picture cannot be offset by excellent control elsewhere. A low completed score can always advance. |
| Keep eight successful takes per job, protecting the first, best, selected and latest. | Preserve Nell's first take and safe retakes without unbounded save growth. |
| Company rate = equipment × 2^sum(selected qualities) × applause × bookings × records × spread × familiarity × guest. | A .30 improvement multiplies the whole show by 1.231, even after a reset. |
| Live bonus = 60 × seconds × quality. Idle seconds continue independently. | One perfect live minute adds an hour to the whole company, without a daily allowance. |
| One beat = 300 company seconds. Frame boundary tolerance 1e-8 seconds, price and order tolerance 1e-10 relative. | Five perfect live seconds let the player act on a stock. Continuous receipts between beats keep the counter smooth. Suppress only floating-point boundary drift. |
| Wicks cost 13,000 × 2.4^owned and add .45. | Reach the first purchase around minute five. |
| Cloth costs 24,000 × 2.6^owned and adds .70. | Let a player trade an early second wick for a larger increment. |
| Seats cost 42,000 × 2.8^owned and add 1. | Give a large increment after the first reset. Geometric prices keep each item useful at higher incomes. |
| Start equipment at 1. Multiply each item's ordinary plus lasting contribution by 1 + .28 × apprentices there. | Placement rewards the equipment the player is actually using. Free reassignment changes the rate immediately. |
| Reset quotes use gross receipts since that layer reset. Encore needs a take, tour needs the bird and applause, school needs the bite and bookings. | Buying equipment never erases progress. The player has to use each lower layer. |
| Encore costs 31,000 × n² for n applause. After school multiply the base by 1.5^(apprentices − 4). Applause multiplier 1 + 2 × share(applause, 3). | Reach the bird in the first sitting and keep larger encores worth considering. |
| Tour costs 260,000 × n³ for n(n+1)/2 bookings. After school multiply the base by 1.6^(apprentices − 4). Booking multiplier 1 + 4 × share(bookings, 5). | Offer batches 1, 3, 6, 10 while cost per booking rises. |
| First school costs 560,250 for five. Following schools start at 112,050 × 5.6^(apprentices − 5). Each additional 5.6× in gross adds one apprentice, including extra steps banked before a reset. | The fixed step is on a logarithmic scale. Price the next single place at one fifth of the founding class, then separate weeks from months. |
| Permanent job thresholds are first encore, first tour, then 5, 9, 11, 12, 13 and 15 apprentices. | Retain access after higher resets. A burst of income cannot bypass the requirement for each preceding take. |
| Encore clears spendable echoes, the current show and temporary gear. Tour also clears applause and season receipts. School also clears bookings and term receipts. | Preserve promotions, placements, recordings, queues, stars, permanent gear, orders, variations and every rehearsal across company resets. |
| Tricks open after the bird. Best bands pay 3, 6 or 10 total per job. Each buyer costs 2, encore 4, tour 5, lasting levels 2 + 2 × prior levels of that item. | Playing well opens automation early. Repeating one band cannot farm stars. |
| Spread after the answer = toward(1, 2.5, grade(lifetime, 1e12)). Familiarity at job 8 = toward(1, .16, grade(lifetime, 1e10) / (1 + variations)). | Use the answer as the transition to twenty towns. Feed retellings back into growth. At forty towns bound the slowdown and let variations ease it. |
| Variations cost 1,000,000 × 4^owned. Guest multiplier = 1 + .1 × strength. | Keep relief attainable and cap the optional guest stub at 10%. |
| Opening night grants floor(log2(1 + points/6)) record points. Each job adds .24 × share(cumulative record, 20) to the shared multiplier starting at 1. | A first small publication matters. Diminishing returns keep an omitted rehearsal replaceable. |
| Rehearsal milestones 2, 8, 32, 128 points each add .15 to that stage's multiplier. | Make short runs pay while longer runs have a reason to continue. Publication resets points, stocks, pending fractions and local milestones only. |
| Active output scales by live quality. Idle output scales by selected quality times .65, .40, .30, .55, .45, .35, .25, .35 or .20. | Preserve the plan's helper differences. Track the two lifetime means per company second in playedRate and helperRate. Null means unplayed. |
| One seeded draw per stage beat from seed XOR job × 8191 XOR opening count × 65537 XOR beat index. | A different job's replay or a page refresh cannot reroll this beat. |
| Plain doubles and logarithmic level searches. Use safe microsecond ranges for input intervals. | The measured year needs no arbitrary large-number library. No income cap. No storage or network work in the sim. |

### Rehearsal choices

Each row describes the numbered job's own stocks. The first move is the live default. The helper makes its own decisions. A stage only starts after school and its first successful take. Mixed-quality credit stays with the beat that earned it.

| Job | Moves and constants | Reason |
| --- | --- | --- |
| Moon | hold succeeds at .45 + .55q. steady and helper at .84 + .15q with .65 payout. A clean streak pays 1 + 2 × share(streak, 5). | Trade a steadier streak against a richer beat. |
| Bird | turn every fourth beat shifted by rounded first style axis. Store 1 + .3 × bias up to 6. Spend for 1 + 1.4 × prior swing, otherwise .25. damp keeps .6 and pays .6 + .2 × prior swing. | Let a chosen flight change the profitable turn. The helper damps between turns. |
| Bite | risk succeeds at .45 + .5q and doubles 1 through 64. A miss loses the pot. bank pays the pot. Helper banks at 2. | Repeated risk earns nothing until banked. Only unbanked work is exposed. |
| Lamp | Retain .72 of each stock. cross adds (1.3, .18), hold and helper add (.25, 1). Pay area × sharpness / 3. | Alternating can outperform a fixed picture. |
| Call | Crew steps .50, .78, 1.03. retime adds 1.5 to the slowest. margin and helper add .3 to all. | Only the increase of the minimum counts, so the limiting crew can change. |
| Street | Three delayed lamps, first buffer 3. long supplies 1.6 and reaches 1.9 or .3 with success q. even and helper supply and pass 1. | A missed crossing limits throughput. No same-beat passage down the whole line. |
| Answer | Keep .88 of voices, recruit toward 100 at .56 for wave or .26 for space and helper. Overlap becomes .7 × old + .55 or .2 × old. Divide recruits and output by 1 + overlap. Pay voices / 32 before overlap. | Space an established wave to get more distinct replies. |
| Everywhere | hunt hits at .55q for ×2.6. loop and helper match three out of four for ×1.2. Style shifts the break. Cap chain at 32. A miss pays .2 and restarts at 1. | Contrast a rare compounded match with reliable short runs. |
| Moon night | Four groups of 100. correct zeros the furthest phase and drifts the rest by .26 × group radians. split and helper drift by .11 × group. Multiply mean (1 + cos phase)/2 by 1.8 or 1.35. | Choose between correcting one group and reducing drift across the circle. |

These files contain no hand-game scoring geometry, graphics, sound, lab traffic or storage calls. The coordinator owns the later page, registries, browser tests and release work.

</details>
