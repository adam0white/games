# Water Charter · Intern to CEO trial

## Round 3 polish · build 0.3.1

- The third first-time player reported a 24 px Mill drag that spent a move, unclear Dispatch and build instructions, and crowded labels at 320×568 and 1280×720. Steward tracks now show unit ticks, preview the rounded value during a linear drag, and apply a changed value at release. Track taps and keyboard input still select values.
- Dispatch names the unassigned water and its two outlets. The build cue names both routes and highlights their sources. Canvas labels yield to tracks, overlays, and higher-priority labels. Shorter action labels give the mobile row more room, and the desktop tray reserves at least 16 px below it.
- `check.mjs` and `bots.mjs` passed. Node pointer probes covered the 24 px miss, step boundaries, cancellation, and a return to the start. Node canvas traces used estimated font metrics for both viewport sizes. Browser layout and physical touch still need live verification.

## Round 3 · build 0.3.0

- The side branch gets 3, 4 and 4 water for 4, 5 and 6 marks. Each shift must use the inlet and fill its starred order. The lesson sets the first two stars. Bank with a cistern and Boost with cross-feed each ratify with a different allocation on every shift.
- Main first is automatic. Stock is selectable only when the cross-feed has local water whose release order changes the routing. Each valve moved away from its initial setting uses one of three pips. Returning the valve to its initial setting refunds the pip.
- The first commit locks storage and the permit. The optional backline can still be laid before the closure is committed because it supplies that shift alone. Spend and production messages appear at the stock counter.
- The closure board shows each station’s delivery and source or shortage. Either result gets an end card, and the existing save key and layout are preserved. An older in-progress save keeps its committed rows and gets a recalculated draft move count.
- Node tests and bots passed. The pacing bot reports model time and keeps the nine-minute upper bound. The second first-time player finished 0.2.0 in 4m20s and reported that shifts 1 and 2 lacked decisions. The late-input count tracks decisions separately from elapsed time. Node canvas and pointer stubs checked control paths and font scaling. Actual 320×568, 414×725 and 1280px browser layout and physical touch remain for live play.

## Round 2 · build 0.2.0

The first phone-size playthrough finished 0.1.0 in about four minutes and found the last minute less involving than the first. This build replaces the forecast sequence with live board input.

- Draw the cross-feed between Ridge and Terrace or drop the cistern on either station. The first committed shift locks the build. Three forecasts show the current shift's projected routes and levels. A separate dialog confirms each irreversible dispatch. Resetting the current valves refunds moves and preserves committed water and spent forecasts.
- Nera, Ridge, Mill, Baths and Orchard stay visible alongside the Terrace draw. Move the main-versus-stock valve and the three side valves on each new inflow. The first two shifts give four moves. The closure gives three moves and four side-water units, so a careful player protects the marked priority station and chooses one other side station. The charter requires all 18 main deliveries, 13 side deliveries and the marked station's closure order. The board uses a replay of the committed moves without each source to label the closure outcome.
- Both promotions pull the old board into the new one over a 2.8-second skippable full-screen moment. Reduced motion shows the new board immediately. Sound respects the existing toggle. A successful sluice dispatch lights the clinic and shows a resident's reaction.
- The sluice shows commanded water as well as physical fill. The whole track supports a fractional drag and the release snaps to an integer. A repeated Dispatch preserves success. Nera's checked delivery stays beside her station. Crew production and backline spending are labeled next to the spare count.
- Old saves use the existing key. A completed charter keeps its original result. An in-progress steward save preserves the build permit and starts the new incident with three forecasts.

Node checks passed 9/9, with a separate DOM, pointer and canvas smoke for both winning build routes. The careful bot used eight retained build or valve changes in the last 60 modeled seconds and finished in 6m04s. The simulator also checked a fixed-policy 24-incident comparison (22/24 planner, 10/24 repeat, 10/24 greedy). All three agents used three current-shift forecasts and chose their build before committing water. The planner ranks builds with the deterministic model. Variable priorities let Bank win with cross-feed on seed 4302. Matching the same Ridge buffer, cistern and main priority, Bank still delivers 18 and Boost delivers 17.

### Round 2 coordinator check

```sh
node experiments/intern-water/check.mjs
node experiments/intern-water/bots.mjs
python3 -m http.server 8765 --bind 127.0.0.1 --directory experiments
```

Open `http://127.0.0.1:8765/intern-water/` at 320×568, 390×844, 414×725 and 1280×720. On a phone, enable Sound and check the clinic reward, both handoffs and reduced motion. Drag below one unit from off the knob, then cancel a drag. Try both builds and the same cistern plan with both lessons. Double-tap Forecast, cancel a confirmation, reload after committing one shift, and inspect the closure labels before reading the charter. Check the 44px recording checkbox, phone board height, landscape side tray and first-time late-minute involvement in a live browser.

## Round 1 · build 0.1.0

## Pass lines written before measuring

| Check | Pass line |
| --- | --- |
| Do nothing | 9 minutes elapse without a single job clearing. |
| Press the obvious | The same input as the page's most prominent button once per second for 9 minutes cannot reach a handoff or an end card. |
| Sloppy and careful | The bots execute page actions with observed choice accuracy within 5 percentage points of 60% and 95%, respectively. |
| Slice length | Careful reaches the successful end card in 360–540 simulated seconds, including the checkpoint. Time models deliberation and gesture time at the keyboard; actual elapsed play is a phone check. |
| Decision availability | From handoff onward, a consequential input is available immediately or within less than 8 seconds. Also show an immediate-input run can succeed. |
| Lesson carryover | On the same seed and with the same buffer, two certified adaptive lessons produce different district deliveries. Print the outcomes and test that the preferred permit can reverse. |
| Strategic choices | In the visible scoring model each side of clinic priority, buffer location, permit and release policy is strictly better somewhere. Print both witnesses per axis. Fixed recipe is a lesson hypothesis, tested for visible failure and a revision path. |
| Planning | On 24 fixed incidents, a planner with the same action and forecast budget as repeat-last and greedy completes at least 80% and beats each by at least 30 points. At least two permit openings win. An independent reference calculation agrees on delivered water and remaining stock. |
| Idle and recovery | Foreground and closed-run crew stock and decisions match after 5 minutes, 1 hour and 1 day. Both immediate and capped-stock paths can sign. |
| Phone and mouse | At 320×568, 390×844, 414×725 and 1280×720 the playfield occupies at least half the viewport height, controls reach 44 CSS pixels, and play needs no page scroll. A person can find and use both drag gestures, and the station visibly works after promotion. Coordinator verifies in a browser. |

## Builder decisions

- I used a single hillside board with a sluice cutaway, a district map and a second zoom at the checkpoint. Slate masonry and brass controls mark the working parts. The orbital look recolors and redraws the same geometry, so changing it leaves the rules alone.
- The clinic accepts its marked order or one pressure unit extra if the cistern can take at least one. That pressure powers a Ridge relief feeder later. Banking routes two extra units from the apprentice's tank into the prefill turn. Both allocations can clear an order. A successful allocation unlocks its exact recipe and its corresponding adaptive rule. An exact recipe is intentionally brittle on unseen inflows.
- I used three manual dispatches, two audition turns, two district links, a trace, and one movable district buffer. The checkpoint advances to the steward and carries the actual training and construction. It omits the separate network lead chapter.
- A late plan sets a single permanent permit (isolated Terrace cistern or reversible cross-feed), and orders main supply versus local stock. One fill turn feeds two consecutive shortages. The final shortage also closes a main. There are three forecast starts per attempt. Failed agreements can be reopened without losing the taught rule, buffer or optional feeder.
- Certified production is one spare pipe per 45 seconds, capped at six. Three buy a permanent backline that supplies one Terrace unit during a main closure. Foreground, background and closed-page time use the same elapsed-time calculation. Required parts are lent, so waiting confers no access and spends no resources.
- I used a fixed opening seed and no difficulty setting. The trial compares directions, and all playthroughs get the same initial jobs. The simulation also accepts seeds for benchmark incidents.
- I kept audio off by default, used the OS motion preference until explicitly changed, and included a hillside/orbit look. Settings use the shared kit and contribute to the run start event. I used kit telemetry as the explicitly requested exception to no gameplay network requests. The build makes no separate service requests. Game events are enums, booleans and counts, with the kit's raw input trace disabled.
- One builder implemented the trial. Read-only reviewers cover simulation and first-play affordances. The coordinator owns registration, Git, deployment, live evidence and phone checks.

## Tried and dropped

- A clinic order with a single exact split yielded the same operator every time. I kept exact recipes as an audition option and made two forms of adaptive teaching possible.
- The design's two-turn demonstration gave the buffer and bypass only one opportunity to differ. I use a filling turn and two distinct shortages with no mid-incident construction or manual rerouting.

## Decisions from review

- I fixed the trial incident at seed 4302 with flows of 10, 5 and 3. The Terrace main closes on shift three. The district buffer holds 2, the Terrace permit adds 4 of isolated stock, and the cross-feed permit adds 2 of inlet stock and a reversible three-unit link. Each taught rule and buffer placement has a winning plan at this seed with the loaned parts.
- I kept the active forecast's permit and release order fixed until its third shift. Each start spends one of three previews. The player can sign any complete plan after finishing a forecast, revise between previews, reopen a failed plan, or refit the district buffer and retest. The result reports the other permit's deliveries under the chosen release order and checks what the committed plan would do without Nera's rule.
- I show the exact adaptive rule on Nera's inspection. The trainee's gates fill the scene in 650 ms during audition. Reduced motion shows the outcome immediately, and either setting permits immediate input. The manifold drag captures the pointer until release. Keyboard activation on a district also makes the link. A forecast district can be inspected for the main, local store or cross-feed contribution.
- I made spare production saturate without accumulating hidden credit. Spending at full stock starts replenishing from the spent balance. The optional backline is permanent for the run and can matter even on the closure where the Terrace main is shut. Keeping three pipes preserves capacity to pay for a later link.
- I use the kit's recording notice on the opening screen and its switch in Settings. A reload goes directly to the saved decision after the brief opening display, and records a new session segment with the version and resumed stage.
- I shortened the lesson controls so both adaptive choices fit on one row. The actual rule appears on selection. I made the copy hypothesis separately selectable and recoverable. The title and end card have compact copy to keep the map visible at the smallest size.
- Two read-only agents reviewed control affordances and simulator behavior. Their findings led to a cap-aware purchase clock, a fixed preview budget that always leaves a reachable commit, a first-play cue for Nera, and corrected map output for main closure flows. The builder implemented all files.

## Results

Node v26.12.0, trial-only runs.

| Check | Result | Evidence |
| --- | --- | --- |
| Do nothing | PASS | 9 minutes, zero orders. |
| Press prominent | PASS | 540 presses, still at the sluice with zero orders. |
| Sloppy / careful | PASS | 60% / 95% first-choice accuracy across 20 each. Both signed 20/20 with corrections. The accuracy model covers the initial inputs at the sluice, instruction, buffer and steward plan. |
| Careful length | PASS | 6m53s including checkpoint under the documented input-time assumptions in bots.mjs. |
| Post-handoff decisions | PASS | 0s blocked across the measured run. An immediate-input run also signed. |
| Lesson changes the right permit | PASS | With Ridge buffer, Bank + cistern/main delivered 18/18 and Boost + the same plan delivered 17/18, with Terrace at 2/3 in the closure. Boost + cross-feed/main delivered 18/18. |
| Clinic priority | PASS | Cistern/main favored Bank 18–17. Cross-feed/main favored Boost 18–16. |
| Buffer location | PASS | Cistern/main on seed 2 favored Ridge 17–15. Seed 23 favored Terrace 18–17. |
| Permit | PASS | Seed 4302 Bank favored cistern 18–16. Boost favored cross-feed 18–17, both main first. |
| Release order | PASS | Seed 4302 cistern favored main first 18–16. Seed 7 cross-feed favored stock first 18–16. |
| Backline | PASS | On the Boost/cistern fixture the feeder gains a delivery (17→18). On Boost/cross-feed both deliver 18, and skipping the purchase keeps three pipes. |
| Planning | PASS | Planner 22/24 (92%), repeat-last 10/24 (42%), first-shortage greedy 10/24 (42%). Both permits win. All three had three forecast starts. The fixed suite is stratified to exercise different constraint types. Its rates measure those cases. |
| Reference flow | PASS | Independent token-inventory reference agreed over 576 shifts, with and without the optional feeder. |
| Idle / resume | PASS | Open and closed stock and pending choices match at 45.5s, 5m, 1h and 1d. Both immediate and capped-stock paths signed. |
| Node unit tests | PASS | 6/6. A separate Node DOM and canvas stub exercised page handlers from start through a failed audition, pointer-link actions, a closure inspection and a signed charter. |
| Browser and phone | Pending | Visual layout, touch, drawing responsiveness, physical audio, live lab delivery and human timing require browser or device checks. |

## Coordinator handoff

From the repository root:

```sh
node experiments/intern-water/check.mjs
node experiments/intern-water/bots.mjs
python3 -m http.server 8765 --bind 127.0.0.1 --directory experiments
```

Open `http://127.0.0.1:8765/intern-water/` at 320×568, 390×844, 414×725 and 1280×720. Check that the bottom action stays in the viewport with settings closed. Exercise both handle drags, the fixed-copy failure and revision, inspection of the working apprentice, the manifold trace and two pipe drags. Reload from a live forecast, step into both shortages and sign once with each lesson and the same Ridge buffer. On a real phone enable sound and check the first cue, then check reduced motion. Register the slug with the lab, catalog the trial, deploy and read a stored run containing its build and decision events.

Next iteration depends on one play judgment. Does handing the sluice to Nera feel like earning a promotion during the district work?
