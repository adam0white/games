> Historical game handoff: source and CI links below refer to original repositories and may be private or archived. Current game source is in this monorepo.

## Promises, and a player who matters — 2026-12-15

Remaining: a newcomer plays the new rules. The bills of weeks 3 and 4 were set from two measured months, not from twenty.

- A cook who says a time keeps it (`promiseMinute` in `src/sim/kitchen.ts`). They leave for the planned meal, for a need that they announced five minutes before, for prayer, and for what the player asked or allowed, and they come back alone. Help at another station ends after 25 minutes (`HELP`). `test/promises.test.ts` reads this from what cooks say and where they are, on six kitchens.
- A table that asks why it waits is a question to the player (`TableAsk` in `src/sim/kitchen-edition.ts`), at most twice a night. Going costs three minutes of work and buys twelve minutes of waiting.
- Nobody is called out of the bathroom or a prayer. They answer, finish, and then do what was asked.
- A table that eats within 8 minutes pays ₺20 more (`QUICK_WAIT`, `QUICK_PAY`). This is what separates good play from reasonable play, because both serve nearly every table.
- Each firm request slows that cook by 15% for the night, up to four times (`PUSHED`). Letting Dilek go on Friday leaves one cook fewer that night, and she comes back rested with cold dishes made. Keeping her costs her pace on both nights.
- `node scripts/players.ts seeds=20` plays week 1 as four players (hands off, reasonable, good, always firm) and prints who paid the bill. Run it after a change to the rules. `weeks=4` plays the month.
- Every cook has their own sentences (`src/sim/voices.ts`); `test/voices.test.ts` fails when two cooks share one. `esc()` in `src/ui/app.ts` starts its text with a capital “The”, so pass it whole sentences and never a place or a name from the middle of one.
- The red mark on the till bar gives each night a share by its tables (`shareTonight` in `src/ui/board.ts`). An equal share made a Monday on which every table ate look like a failure.
- Nobody is asked to take over the washing while more than six clean plates are left (`actionableStaffing`). The practice on the first night steps aside while a question is open, so the job list stays in view.
- One question is open at a time (`src/ui/questions.ts`): the cook's request, then who takes over, then the table. A cook's job list always opens, with the question as one line above it.
- The button with the clock pauses the game. The clock is slow while a question is open, and the status line says so.

## Freeze, saves and player text — 2026-12-15

Remaining: the browser tests in `test/browser/` run by hand (`pnpm run test:ui`) and are in no check.

- There is one set of rules, `pass@21`. On 2026-12-15 the code, tests and fixtures that served only older rules were deleted, because the owner decided that old saves may break. An older file is refused with a plain message, and an older save gets one plain page with New game. The kitchen played the same before and after the removal: the first week of all ten prepared stories, and one story compared every night from 7 to 18, apart from Murat's lines. 64 screenshots at four sizes looked the same.
- Murat, who looks for work here on the hiring Sundays, eats in the restaurant on night 15 if he never joined the crew and did not come from another game, and says he starts at a delivery depot on Monday (`MURAT_EVENING` in `src/sim/campaign.ts`). The Two Voices tells what he does there. Nothing in this game needs that one.
- A browser test that needs a kitchen in the middle of the story puts one on the device with `keepKitchen` (`test/browser/kitchen-save.ts`). `firstSunday()` in the same file opens a prepared one, so no test plays a week.
- Ids for the engine's events are made from the time of its last input, which every input moves on. Two events of one kind in one paused minute therefore never share an id (`test/same-moment.test.ts`).
- A plan press ran the whole story again, once or twice. The plan page now works on a copy of the kitchen (`KitchenRun.fork()`), and long work runs in short pieces (`src/sim/slices.ts`, `src/ui/working.ts`) with a line that says what is happening.
- The owner decided on 2026-12-15 that old saves may break. A save (format 4, IndexedDB `pass-journal`, keys `kitchen` and `sunday:<week>`) holds the kitchen and the engine's copy of the run without its past (`exportRunCopy(run, { recent: true })`), so Resume replays nothing and the save stays small. It is 0.2 MB compressed at night 1 and 0.4 MB at night 18. Resume took 80 ms and 320 ms in Chromium, and about the same in WebKit, on a busy Mac. Each save carries a stamp. A window that is behind the latest save cannot replace it and says so. Earlier saves get one plain page; their records stay on the device.
- A closing page writes once, under the key `closing`, because it is gone before it could read the stored record and then write. The next open checks that record against the stored one. A press that is still being worked out when the page goes is not saved; a WebKit reload lost a finished press once in ten tries. `test/browser/resume.browser.ts` checks it in a real browser.
- The saved copy never leaves the device. The lab and Feedback receive `labRecord` (`src/ui/lab-record.ts`): seed, inputs, summary, version. A lab recording opens in the game through “Open a copy from a file”, unless the run began with a person from another game.
- Nothing in play may read the engine's past, because a resumed kitchen does not have it. The kitchen keeps each cook's last seven closed days itself (`KitchenRun.closedDays`). The full archive (`checkpoint`, `verify`, `cloneState`) is for tests and refuses on a resumed kitchen. `test/without-the-past.test.ts` checks play, save, file and release.
- Cooks' sentences come from `src/sim/cook-words.ts` and `src/sim/lines.ts`, written from the engine's records. The engine's own sentences must not reach the player. `test/plain-words.test.ts` checks this and catches a line repeated in one night. Set `PASS_WORDS=<file>` to write out every sentence it saw.
- Leaving a Sunday takes 8 to 9 s at week 2, because the days off are played in full. The page shows the day and time as they pass. Every other press measured at night 18 takes under 3 s.
- The menu item is “Help and version”. The replay check, seed and engine version need `?lab=1`.
- “Begin at the second week” and “Begin at the first party” open a file made in advance: `src/starts/<pace>-<seed>.bin`, the kitchen on its first Sunday, one for each story in `FIRST_WEEKS` (`src/sim/firstweek.ts`) and each of the two paces. The page fetches one file, only when that start is pressed. In the built game the start took 0.3 s in Chromium and WebKit on 2026-12-15; playing the week took 50 to 70 s. If a file is missing or the rules or framework changed, the week is played as before (`src/ui/ready-starts.ts`).
- After a change to the rules, the cooks' sentences or the framework, run `pnpm run starts` in `games/pass` and commit the ten files (3.4 MB, about 14 minutes). They are committed, because making them in every build would take as long. `test/first-week-start.test.ts` opens all ten and plays one story to compare it in full, so it fails when the files are out of date. `pnpm run starts --check` compares all ten. `FIRST_WEEKS` lists only stories where the helper pays the first bill; the script stops if one no longer does.
- A party start opens the doors and stops 20 minutes before the party. The button names that time, and the pass then says what the plan did.
- A native dialog gives the focus back when it closes, and its `close` event comes later. Only focus something in that event if nothing else has the focus (`whenMenuCloses` in `src/ui/app.ts`). `renderPanel` knows a button by its `data-*` values, so give a new button one that says what it does. `test/browser/keyboard.browser.ts` checks both.
- A request does not interrupt a bathroom visit or a prayer. The cook answers and finishes (`test/asked-during-visit.test.ts`). Before 2026-12-15 each request started the visit again, so a file exported before then can differ when replayed.
- The kitchen picture (`src/ui/scene/`) follows Stairwell's: `view.ts` lists every fact the picture may know and reads all of them from the running kitchen, `layout.ts` holds the places, `people.ts` the cooks, `kitchen.ts` the rest, `scene.ts` keeps the nodes and moves them. `cookWords` and `inWords` say the same for a screen reader. Put a new fact in `view.ts` first. `test/scene.test.ts` compares the picture with the kitchen in each minute of four nights.
- What the picture means: three or more jobs waiting is hurrying; smoke is food that was started, is still owed, and has nobody near it; a dashed outline is an empty station, red when work waits there. Murat is drawn from 20:20 to 20:58 on night 15. The game only says that he ate before 20:50, so that half hour is an assumption.
- The service page has one layout (`src/ui/service-layout.css`). Every row above the cooks' buttons has a fixed height, so nothing moves the buttons. A longer line for `#status` or `#caption` must still fit; `test/browser/scene.browser.ts` plays a night at two phone sizes and checks both.
- The newest reply is in `#caption` only. Payments and older lines are in “Earlier conversations”. The orders in words, the ingredients and the lost tables are behind the Orders button.
- Do not run `pnpm run starts` while the browser tests run: it rewrites files that the test server serves, and the tests then read an empty game.

# Monorepo migration candidate — 2026-11-10

Remaining: finish and pass current game and shared checks, review the source and local migration, validate the assembled build and replay, and obtain the required integration and release approvals. The original site remains authoritative. No monorepo deployment or data migration is claimed. The game-owned runtime now targets only npm HF 4.17.0 and pass@20; old notebooks are refused and historical tests are retained under archive/historical-tests. Current HF4 replay and continuity have focused local evidence; see the migration report for the remaining gates.

## Upkeep follow-up — 2026-11-05

Remaining: integrate open Clarity work, qualify HF 4.17 replay and release, and obtain the owner's readiness judgment. Recheck F-2509 on 2026-11-12: the delivered bathroom drawing did not reproduce Sonia's historical phone-label cause or establish her judgment. Recheck the current public modified-learner verdict and same-tester return on 2026-11-12: neither was observed in the bounded controls and player rounds remain paused. Recheck shared attention and obligation contracts on 2026-11-12: their generic HF owner must establish the missing authority-bound evidence and reassignment semantics. F-2510 retains its 2026-11-10 recheck. Dates are engineering follow-ups, not appointments. Historical receipts below remain unchanged.

# Week-two production evidence — 2026-11-03

Remaining: F-2510’s historical cause, whole-week success and player acceptance remain open, with a 2026-11-10 recheck while player rounds are paused. Other Pass Deferred asks and the owner’s readiness acceptance remain separate.

[The fixed-seed technical control](docs/lab/week-two-control-2026-11-03.md) records a real first-week-two flatbread portion after one noninsistent Selim oven ask and actual assent. Complete host replay and native verification of all 7,177 transactions passed. All 61 inputs and a bounded receipt are archived; the complete private exports remain preserved. This documentation changes no gameplay, dependency or deployment. Older checkpoints below are historical; the bathroom drawing is already delivered as ec912438.

# Bathroom drawing qualification — 2026-11-03

Remaining: signed source, exact independent Codex review, green CI, integration, normal deployment and live checks. The owner accepts readiness. F-2509 remains open for Sonia's historical phone-label cause and player judgment, target2026-11-03.

Only current pass@20 rendering changes. A labelled bathroom has its own drawing position between the storeroom and back door. The figure and short speech bubbles share one pure position lookup. Toilet figures use x250; the yard/back door stays x318. Other editions keep their existing coordinates and drawing branches. The existing Said at prefix is unchanged. No simulation, saved words, native activity, time, faith or difficulty changed. The early candidate left bubbles on the old lookup; source review found and corrected that before qualification. The actual cut has no short speech bubble, so this is not a runtime bubble witness.

Normal Node26 lane/build and the existing real18:34 public-import control passed at360×690 with tap and1280×800 with click. Both match the complete game/native state and native replay, show Dilek in the bathroom atx250 and leave the back-door label atx318; zero page errors or horizontal overflow. Root inspected both new screenshots. All33 observed identities exited and270 source hashes matched. The diagram remains small on the phone; no general readability or historical-seed reproduction is claimed. Evidence: ~/code/.lab-scratch/games-deferred/pass-bathroom-scene-qa1103.

Past-speech PR23 already delivered signed096ede55ffc3365c544b7245551ce63556a40860 with exact CLEAR, green source/main CI41565358312/41567315713, normal deployment and clean live manifest. Both live public-import/replay sizes passed. The complete caption is reachable by scrolling its phone pane. Earlier candidate entries below are dated history.

# Past-speech caption qualification — 2026-11-03

Remaining: signed commit, exact independent Codex review, green CI, integration, normal deployment and live checks. The owner accepts readiness. F-2509 remains open for historical cause, diagram placement and player judgment, target 2026-11-03.

Current pass@20 actor captions now say “Said at” before the existing speech time. Actual words, narrator captions, other editions and all simulation behavior remain unchanged. A current public-export trace found native, accepted host and projected activity IDs agree at Dilek’s 18:21 explanation and 18:34 bathroom activity. At 18:34 a staffing card takes priority over a pending phone request. This does not reproduce Sonia’s historical seed or prove a phone-label bug fixed.

Normal Node 26 check:lane and build passed. The existing public-import control passed at 360×690 with tap and 1280×800 with click, retaining the complete game/native state and matching native replay. Both show “Said at 18:24” beside current time 18:34. No page errors or horizontal overflow; all 29 observed identities exited and all 270 source hashes matched. Root inspected both screenshots. The phone caption is clipped at the existing panel boundary, and bathroom/yard still share back-door geometry. These limitations remain open. No new repo tests or player round. Evidence: ~/code/.lab-scratch/games-deferred/pass-speech-label-qa1103.

Earlier candidates below are historical. Flatbread PR22 delivered signed32c8f79 after exact CLEAR, source CI41554458312 and main CI41555379588 attempt2 SUCCESS. The first main attempt failed the existing 5-second staffing test and remains recorded; no cap changed. Normal deployment and both-size live replay checks confirmed32c8f79, dirty:false. Money/prediction PR21 likewise delivered signedff82356 after exact CLEAR and green CI, normal deployment and both-size live checks. These technical deliveries do not establish whole-week success or player acceptance.

# Flatbread stock wording — 2026-11-03

Remaining: signed commit, exact independent review, green CI, integration, normal deployment and live checks. The owner accepts readiness. F-2510 flatbread wording is qualified locally; it is not delivered yet.

Only current pass@20 service copy changes. The stock panel explains flatbread is food baked in the oven for tables and labels the value as portions left to prepare. Other editions retain their exact prior string. The value is oven ingredient stock; zero does not count ready food. Week 1 has no oven menu; week 2 introduces it. No simulation, timing, faith or legacy behavior changed.

Normal Node26 check:lane and build passed. A private automated project smoke used public New game and Open the doors at 360x690 with tap and 1280x800 with click. Both displayed the exact explanation and zero stock without horizontal overflow, within the original 30-second case caps. No game-state edits, produced-flatbread, played week-two or player-acceptance claim. No screenshots. Evidence: ~/code/.lab-scratch/games-deferred/pass-flatbread-qualification1103.

## What remains — 2026-11-02

Other Deferred asks remain open. The coupled prayer and running ordinary review witness remains open, with a target of 2026-11-03. Player judgment and the owner's acceptance of game readiness remain. Friends' playtests and Show HN remain paused. No new player round was run.

## F-2507 interval and rush wording delivered — 2026-11-02

Signed `a201f421a1a23495b54906a84af053d1bb202ad9` merged in PR20 after exact Codex CLEAR and green source CI41543412050. Main CI41544518032 is also green. Normal deployment serves this commit with dirty:false. Public board controls at 360×690 and 1280×800 pass both cooks' selected intervals and rush warnings, changed nonrush interval, save/reload, full native replay, export and public file-import replay; no page errors. The actual earlier technical control includes relief refusal. Accepted relief and the reported 19:48 meal after a 21:00 plan remain unproved. No scheduling change, player round or readiness acceptance is claimed.

## Early money and prediction wording candidate — 2026-11-02

Remaining: a signed follow-up, exact Codex clearance, green CI, deployment and live checks. The accounting correction passes the normal Node 26 lane and build, the host-only wage/surcharge counterexamples, and three mobile plus two desktop controls under their original caps. Initial source 965df66 and its two verified review findings remain preserved; no clearance of that old head is claimed. The current board now explains actual till, estimated bill and the current gap per remaining service night. The board estimate now includes projected current-crew pay for every remaining service, including tonight, plus accrued wages, carry and the recorded creditor surcharge. The board target and explanatory line share that estimate. The line warns that future service and costs change amounts; it is arithmetic, not a success forecast. Each job prediction gets a local “Possible reply” label. Actual speech, native decisions and activity remain unchanged. The focused host-accounting control reproduces and now passes the two review counterexamples: a Saturday gap of 160 rather than 120, and a recorded-surcharge gap of 500 rather than zero. These are host-only accounting inputs, not a played week-two native run. F-2510 flatbreads, historical status/meal collisions, accepted relief and player acceptance remain open.

## F-2500, F-2502 and F-2505 technical delivery — 2026-11-02

Signed source [b61b555737f71f40acee43d6e55f564c20a17427](https://github.com/adam0white/pass/commit/b61b555737f71f40acee43d6e55f564c20a17427) (archived private source) merged in [PR 18](https://github.com/adam0white/pass/pull/18) (archived private source) after two exact Codex CLEAR reviews. [Source CI 41524577038](https://github.com/adam0white/pass/actions/runs/41524577038) (archived private source) and [main CI 41526567687](https://github.com/adam0white/pass/actions/runs/41526567687) (archived private source) were green at that SHA. A normal production dry run and deployment succeeded. The [live release manifest](https://pass.adamwhite.work/release.json) matched the built commit, reported `dirty: false`, and named Human Framework 4.12.0.

The automated project live smoke passed in 16.564 seconds with zero page errors. It covered a native mobile tap at 360 x 690 and desktop at 1280 x 800: fresh New game, saved pause, full native Replay, download, reload and Resume, native Replay, public Debug import through the file chooser and confirmation, and native Replay again. Two current exports were 1,003,118 and 1,003,146 bytes; root verified their hashes. Root also verified that all 14 sampled IDs were gone and all 270 source hashes matched. The smoke used fresh fictional test profiles, DNT 1, no POST or Feedback, and no screenshots. The first harness attempt blocked a functional identity frame GET. Allowing the source-backed public GET to the identity endpoint and assets let New game pass; no production patch or authentication bypass was used. The existing default Chrome extension inventory did not return, so no interactive check is claimed.

The smoke covers opening, saving and replay, not a full Sunday or service journey. The earlier 17 native controls and nine save and wording cases retain their prior runtime bindings. Green current full native CI is not a new playtest. The one Monday recovery comparison remains a single technical scenario: 240 in actual till receipts and 6 served versus 200 and 5. It does not establish general success, undo, or override of refusal. Unknown same-opening collisions still fail closed and leave the game unsaved. There is no cross-tab, eviction or external backup guarantee. Current new games use the single 4.x behavior without an opt-in. Faith and game behavior remain intact. The owner accepts feel separately from these technical checks.

The candidate checkpoints immediately below are historical. This documentation-only update does not require an app redeploy.

## Save custody correction — 2026-11-02 (historical candidate)

Remaining: normal lane/build, signed follow-up, independent review at its exact SHA, green source/target CI, deployment and live checks. The owner accepts readiness. The existing managed worktree stays under RESUME.

Review of signed2a4b313 found that failed-Resume custody was lost after another reload. The causal browser control reproduced loss of the original raw journal after a confirmed different-lineage New game. Custody now defaults to retaining an unknown stored head. Only an exact lineage/digest/ordinal/time head successfully resumed or atomically committed in this page may be replaced without retention. Failed reads and failed Resume clear that validation. The opaque journal cursor and storage schema are unchanged.

Five browser controls pass: read failure, invalid current journal, aborted replacement, failed Resume followed by another reload, and a confirmed valid same-opening prefix rewind. The last is an I/O component: it authors only notebook routing metadata to a real native prefix, then uses actual Resume, notebook confirmation, native replay and persistence. It is not a full Sunday journey. Its first failure exposed a separate rewind call missing the existing continuity authority record. Rewind now passes the saved continuity through the same guard as file import, retaining file-origin behavior and acquiring no shared ownership.

The blanket-retention intermediate candidate was rejected because it blocked valid same-opening replacement. Unknown same-opening collisions still fail closed and report an unsaved game. These controls do not establish cross-tab safety, eviction resistance or an external backup. The earlier17 native controls remain prior evidence; no new full native run is claimed by this storage follow-up. Prayer-plus-running scheduled review remains deferred to2026-11-03.

## Combined candidate — 2026-11-02 (historical)

Remaining: signed follow-up source, exact independent Codex review, green source/target CI, normal deployment and live checks. The owner accepts readiness. Friends and Show HN remain paused. The RESUME instruction retains the existing managed worktree.

Application files remain byte-identical to signed7564955550483820757835a3fd7240e45c104516. The follow-up corrects native test premises and records their scope. The normal lane passes with24 existing lint warnings; all17 focused controls pass on the current candidate. The prior ten save/wording/full-night browser controls cover the unchanged application bytes; no new browser result is claimed here.

Clearing follows the fixed24-input public policy. Dilek owns the accepted clearing activity, and Selim's duplicate creates no second choice. All three ordinary/cold/interrupted arms conserve12 plates at every step when the plated, unserved T11 is included. The interrupted abandoned plate keeps its original fallback. Full host/native replay and cold continuation pass.

The1115 menu-building control uses the actual renewed toilet activity and proves a pure menu containing prayer, toilet, break and home. The protection control observes the same native identity and end across1115 without a decision. The two ordinary scheduled-review controls remain separate. The coupled prayer-plus-running ordinary review remains open in Deferred for2026-11-03; these tests do not prove it.

Current4.x admission refuses historical native/1 and host/1 files while preserving their raw fixtures. The old historical unit body is retained as inert evidence; it is not reported as a current positive replay. The actual current modified/assented lesson controls retain full native, host replay and cold/useful-next checks.

The recovery guidance still has one preregistered Monday comparison:6 served/240 actual till receipts versus5/200, through authored22:00 close and ordinary evening to23:10, with actual refusals, costs and complete replay. This is one technical scenario, not general benefit or player acceptance. Save-lineage collision can still leave an identical-opening fresh game explicitly unsaved; no cross-tab, eviction or external-backup guarantee is claimed.

## Earlier correction checkpoint — 2026-11-02 (historical)

Remaining: prove a physical F-2502 recovery route, implement only supported UI, run the combined normal lane and exact independent review, obtain signed source/target CI and deployment/live checks. The owner accepts readiness. Current candidates are uncommitted.

F-2500 now passes three prepared browser controls: a journal read failure blocks replacement; a failed Resume preserves the original journal and raw chunks across confirmed replacement; an aborted replacement transaction preserves both stores. The read-error path does not treat an unknown save as empty. The existing atomic transaction and collision refusal remain. Equal-opening collision may leave a fresh game unsaved; that is not a proven usable new-save outcome. F-2505's earlier six controls and lane pass remain separate and preserved.

The first F-2502 fixed-seed control did send Dilek home, then Selim's ordinary cold request returned modified and selected grill at17:27 before the selected ticket arrived. It stopped before actual cold work, payment or the missing-UI assertion. This is a scenario prerequisite failure, not UI RED. A source-only revision keeps that refusal, waits for the already selected ticket, and makes one existing keyboard Insist request with the existing warning/cost. It still requires actual assent, cold work, ordinary grill return, payment, matched no-recovery difference and full replay in both arms. The revised control is UNRUN. No recovery UI or simulation change has been made. No retries, seed search, forced assent or weaker acceptance assertion is authorized.

Earlier dated entries follow and may show superseded pending states.

# Pass handoff

## Guest-start repair candidate — 2026-11-01 (source only, UNRUN)

Remaining: root execution and exact independent review. The first current F-2505 browser attempts failed: attempt2 selected historical matching speech after a bathroom transition; attempt3 found no ongoing accepted visit. Both remain in `games-deferred/pass-f2505-browser-first1101-attempt2` and `attempt3`. This candidate settles current guest decisions through the existing explicit foreground path and checks actual public activity before recording heard/washing or the three-minute promise. Failed starts retain the actual verdict and record a narrator notice; actual activity IDs bind completion and interruption. Historical HF3 routes remain unchanged.

This changes deterministic current host behavior. New pass@20 games use host/checkpoint/journal schema `pass-hf4/2`; `/1` files and native saves require a fresh game. Native admission uses the same header so existing original-preserving storage retains incompatible saves. Sunday rewind accepts the current journal header. No legacy continuation or edition switch is added. The six F-2505 controls remain: two sizes, one labelled host-only fallback and one each tap/hold/keyboard. Witness selection scans all matching actual speaker/time evidence and requires the same public HF activity ID. The 360 control adds full host/HF replay, actual guest evidence and old-schema refusal checks. Every execution gate is UNRUN for these bytes. F-2502 is not implemented. Root retains this worktree and cleanup. Full patch, backup and rationale: `games-deferred/pass-guest-start-repair1101.md` and `.json`.

## F-2505 source candidate — 2026-11-01 (uncommitted, controls UNRUN)

Remaining: run the written ordinary-input pass@20 explain-wait browser controls and review the full candidate before any commit. The controls construct seed 42 night two from ordinary inputs, fail if its accepted event is absent, check its cook/time/guest/ticket and original topic, and cover dated display, a real activity transition, a labelled host-only open request and missing/ambiguous evidence. Tap, hold and keyboard controls compare the existing input, answer, trust and full host/HF replay. All controls are UNRUN, including runtime, tests, review, CI and deployment. This source-only candidate does not establish player acceptance or fix any player ask. F-2502 and F-2500 remain source-trace follow-ups; do not infer free cover, obedience, automatic undo or a successful saved reload. The director retains the worktree and runs the checks. Handback: `~/code/.lab-scratch/games-deferred/pass-f2505-control1101-result.md` and `.json`.

## Player-loop documentation checkpoint — 2026-10-31

Second retest asks F-2496–F-2510 (panel on 288b2fda, 2026-10-31) are recorded as a dated Deferred section in `docs/design.md`, with dates 2026-11-03 and 2026-11-10. This documentation update fixes no ask and changes no runtime code. It does not import the sealed source packet; that packet is prospective in the human-framework repository. The owner's two-iteration rule ends the player loop once this documentation is integrated.

Dated follow-up, 2026-10-31 (coordinator ruling 09:24Z): the Deferred section also records an unranked entry for Maya's phone "talk another time" button ("does nothing I could see"; no F number, not rated blocking), moves F-2500 and F-2502 to 2026-11-03, gives F-2497 a reason for 2026-11-10, and puts F-2505 first in line for 2026-11-03. Fifteen asks stay. This is still not a no-new-blocker finding, a fix or owner acceptance. Chronology: PR16 merged as 9879d70 before the required Opus or coordinator clearance of that exact commit. A later Opus read and green main CI do not undo that. Documentation only: nothing here is bundled into the app (`public/release.json` stamps only the commit hash at build time), so no deployment is required for this text.

The retest used the deployed clean288b2fda/HF4.12 build. The earlier release checkpoint below records the pre-delivery state; its old live pin and pending gates are historical. Technical runtime proofs and the owner's readiness decision stay separate from this player-loop record.

## Earlier release checkpoint — 2026-10-31 (historical)

Remaining: final exact-source clearance and hosted CI, exact merged-main CI, normal deployment, live checks and same-player retest. The owner decides pacing and absence on 2026-11-03. Live remains b6e919a; the later source changes are not deployed.

PR13 source65cfe9454e38cbd2c014e8a00e18718363feb27d had exact Codex/Opus clearance and green source CI, then merged768adae57a3bfc2242b618a9fa86eb5ff48b125e. Main CI timed out twice. PR14 final source713da9d9370a24e9eff7455beffdce3fc7550c65 had exact Codex/Opus clearance and green source CI41161646232, then merged92ab3b5452824d87211169772cf46b287e731111. Its main CI41162697999 failed because the historical-native grill test ran120296ms against its120000ms cap. No retry was used for that failure.

Under the owner's2026-10-31 ruling allowing redundant tests to be cut, signedfc4ad998e754e2ce5b970a8ac508469f6f9be3a5 keeps one genuine historical cold restore, the same two ordinary requests, six steps, every no-credit behavior assertion and one final full-prefix-plus-suffix HF verification. The duplicate restore, duplicate steps, historical twin-state equality and duplicate initial/twin verifies were removed. The dedicated current replay/cold-restore control is unchanged. The historical unit is not a current public modified witness; that witness remains unobserved, review2026-11-03. The120000ms cap, fixtures, shards and product code are unchanged. Exact shrink bodies have independent Codex CLEAR and Opus CLEAR atfc4ad998; local focused7/7 and lane0 do not establish hosted CI or delivery. This successor changes only this release checkpoint; its exact clearance and CI remain gates.

Earlier candidate notes below record the state when written. Their unsigned/uncommitted status does not describe later signed or merged work. Technical delivery, same-player retest and the owner's readiness acceptance are separate.

## Earlier candidate notes (historical)

## LIGHT fixes candidate — 2026-10-30 (uncommitted)

Branch `gd-pass-light-fixes1030` on b6e919a, HF4.12.0, client 0.5.12 / kit 0.5.29. Candidate only: not signed, not delivered. It covers F-2166 (partly), F-2167, F-2168, F-2169, F-2172 (note) and F-2175 (CSS, unverified visually). It makes pass@20 the only new-game edition; pass@19 refuses clearly and originals stay stored. The per-ask status, owners and dates are in the “LIGHT retest asks” section of `docs/design.md`. This candidate changes pacing: the five-minute review keeps a cook’s own running activity, and bathroom and prayer visits are no longer cut. One bounded comparison (seeds 7, 42, 99, Monday, every question answered “leave it empty”) showed more served, fewer walkouts and fewer empty minutes than b6e919a; see `docs/design.md`. Difficulty is not claimed unchanged; the owner decides on 2026-11-03. Follow-up 2026-10-31: the status line keeps other empty stations alongside a left-empty answer, the early-table warning names the time the station actually empties, and CI runs three native shards. Open engineering: live checks for F-2173, F-2174, F-2175, F-2176 and the F-2166/F-2167/F-2168/F-2172 displays. F-2166 question counts are not closure and the owner decides the absence policy on 2026-11-03. Independent body review of the 41 bodies is CLEAR; the signed SHA, Opus CLEAR, exact CI, deployment and owner-size browser checks remain. Evidence: `~/code/.lab-scratch/games-deferred/pass-light-fixes/`.

## Current-file comparator repair candidate — 2026-10-30

Uncommitted `gd-reader-pass-file1030` candidate composed with signed copy commit4798da86 on delivered b4af546. Import and Debug Verify now rely on the existing complete `validateReplayFile` check; redundant raw JSON fingerprint comparisons are removed. Simulation fingerprints, exports, HF hashes, authority schema, save format and dependency pins are unchanged. The regression uses real cast-talk input, reload, public file selection, file nonownership/native-byte preservation and host/HF corruption refusals at360x690 and1280x800. Retained actual delivery-file reproduction and fresh candidate proofs live in `~/code/.lab-scratch/games-deferred/pass-reader-file-fix/` and `resume-pass-reader-file-fix-report.md`. Director owns SAME-reviewer confirmation, signing/CI/delivery; no commit/push/review/deploy is authorized here.


## Portable reader R2 authority boundary — 2026-10-30

R2 supersedes the reviewed candidate's unsafe missing-denial default. New current chapters and continuity saves require `pass-authority/1` and explicit denial lists, including empty lists. Both records must agree before native activation, recording, journal-cursor adoption or save. Missing/contradictory current notebooks refuse with keep-original/start-fresh wording; no roster/catalog backfill occurs. Gameplay release remains normal while unestablished or denied chapters cannot stage a source. Original production and reviewed-candidate evidence remains immutable. R2 patch/proof/backup are separate in `pass-reader-r2/` and `resume-pass-reader-r2-report.md`; director owns bounded reviewer confirmation and all integration/release steps.

## Portable reader candidate — 2026-10-30

Uncommitted candidate in `gd-reader-pass1030`; director owns review/integration/release. The live baseline remains8eff0b3, HF4.12/client0.5.12/kit0.5.29; pins are unchanged. Per-person host admission now skips incompatible histories before the unchanged whole-head atomic CAS. Only skipped IDs and plain reasons persist; full unowned originals stay solely on the shelf. Pinned skipped IDs block source projection, checkpoint, terminal and fork paths, including reload/file paths. Accepted source archives and file nonownership remain. Current source-projection refusals are preserved. Original live unknown999 success and validv1 failure evidence is immutable in `~/code/.lab-scratch/games-deferred/pass-reader-proof/`. Candidate checks, local public-UI controls and full patch/backup are separate under `pass-reader-candidate/` and `resume-pass-reader-candidate-report.md`. No certificate, review, commit, push or deployment is authorized here; director acceptance remains required.


## Remaining panel source — 2026-10-29

What remains: independent recheck, exact source CI and ROOT integration/main CI/normal fresh managed deployment/live controls/cleanup. The owner/eligible player acceptance and the same-tester retest remain paused, review 2026-11-03. This source increment runs no player rounds or screenshots.

ROOT delivered the prior bounded host batch in f34b437 (PR7); exact source CI40829839136 attempt2 passed473 tests, exact main CI40838774222 and normal deploy dc6740ba have the parent receipt in `~/code/.lab-scratch/games-deferred/recovery-pass-delivery-report.md`. Its local full cold/native proof and eight actual direct live pointer/export cases are separate scopes. That delivery did not disposition every literal panel clause; the one-PR target was missed and disclosed.

Current remainder source covers F1960–65/1969: actual station-gap warnings and Selim’s public authored prayer window, full wrapping header/status/guesses and reachable crew, cook-labelled Change controls, tap/keyboard insist through the existing ask/cost/guards, compact separate station/cover outcomes with full cook-labelled answers in disclosures, work-area/cold-side/rush context on each board, and a desktop board that uses its reading width. Prayer notice shares the unchanged authored1115–1160 agenda values. It describes a scheduled fictional window, never a guaranteed choice, missed prayer or a ruling. Guesses stay approximate; actual replies still supply their recorded reason. Slowdown words now have their own wrapping row while Saturday’s bill remains visible.

F1966 Feedback prefill/edit/change/clear and F1967 native Resume already exist. F1968 has actual private invitation/heard-source/room/clearing routes; availability cannot establish Tessa’s satisfaction. Earlier Deferred resignation, guest replies, wedding supply failure and hire voice are implemented mechanisms in the current kitchen; old opt-in candidate headings below are historical, not a second current engine. Original tester reports remain verbatim. Complete literal GDI/GDR/GDL/panel and ranked-ask/conditional-return dispositions, contracts and dates are recorded in `recovery-pass-remainder-literal-rowmap.json` in the scratch directory. Root alone changes canonical inventory/ledger.

A source-gated three-minute Selim grill-guidance request now uses existing cooks, actual waiting food and separate ordinary learner job choices. Completion and actual food work record bounded practice; this does not complete the whole-station horizon or award competence. Current 4.12 controls observed a deferred learner decision without food credit. The modified-learner case is covered only by a labelled historical-native unit test; the current public modified verdict is unobserved (review 2026-11-03). An actual refused verdict was not observed in the bounded controls; the owner’s readiness and the same-tester retest remain separate, review 2026-11-03.

Voice evidence API availability is real, but authority-bound public experienced-felt/outcome-to-request data remains unavailable. All/HF4 director owns that contract; Pass owns stable host linkage/adoption, check2026-10-30. Shared obligation/satisfier/reassignment and generic attention semantics remain All/HF4 dependencies, check2026-11-03; preserve last-cook convention and no arbitrary click cap. HF 4.12 is adopted in this integration. No body/mood/grant/words/private-state inference supplies felt. Current graph is 4.12.0/0.5.12/0.5.29 with one HF4 public behavior and original-preserving clear refusal for unsupported saves.


## HF 4.12 adoption — 2026-10-29

This adoption was delivered at dc3; the current panel integration still needs its own gates. The owner accepts game readiness separately. Delivery receipt: `~/code/.lab-scratch/codex/pass-hf412.md`.

Current graph: published HF 4.12.0, immutable client 0.5.12 and kit 0.5.29. Read upstream CHANGELOG from the actual current pin 4.8.1 through 4.12.0. New runs remain pass@19. Accepted history inspection uses `readRunHistory`; full native exports remain complete archive format 7. Native autosave uses HF's append-only journal with a matching host snapshot, chunks and committed head in one IndexedDB transaction. The cursor advances only after storage succeeds. Recovery executes the full journal. Each write appends only new chunks. Recovery still reads and executes the full history; no constant-cost recovery is claimed. An aborted transaction preserves the previous save and can retry from its committed cursor.

The existing People dialog shows the chef's live self affect and learned outcomes in words only. Other cooks' hidden affect and expectations remain unobserved. Kitchen verdicts and selected reason sentences now belong to the HF phrasebook. The current answer path uses the framework's recorded suggestion rendering instead of the host's index-based narration selection. Historical narration remains test-only. Pass uses no newborn or retelling input.

Native saves and files claiming an unsupported framework refuse with a plain start-new-game message and remain stored. Before this integration, the dc3 file importer incorrectly replayed a 4.8 format-2 envelope under 4.12; that was not exact continuation. This edition makes no 3.x compatibility or cross-game journey claim. All historical replay-hash tests and their pins stay unchanged; no replay pin was weakened or updated. HF's current engine identity, archive codec and recorded wording intentionally differ from 4.8.1; current replay/restore equality is tested under 4.12.0.

CI runner deadlines: journal recovery receives 30 seconds; the existing two-service clearing/replay control receives 300 seconds. The initial CI run exceeded their 5/120-second deadlines while all other assertions passed. Their inputs and assertions are unchanged.

Hosted review is waived by coordinator ruling 2026-10-29T09:25Z. This task runs no hosted or extra independent review. Technical delivery does not accept game readiness or authorize a new player round.


## Current host follow-through — 2026-10-29

Historical source-freeze note: this bounded batch was subsequently delivered by ROOT in f34b437; the new remainder above has its own outstanding gates. Source controls are not delivery. The owner accepts readiness separately; owner/player retests remain paused, review 2026-11-03. No player round, friends' playtest or Show HN was run.

This historical batch used HF4.8.1, client0.5.7 and kit0.5.24. Current 4.12 saves use the journal and older engine saves refuse while their originals remain stored. Historical engines remain replay-test dependencies, not an alternate current engine or public selector.

The existing public check-in remains. Current service also offers a three-minute private invitation to an actual employee. HF may choose current work or a bodily need instead. Only that accepted conversation's actual completed activity discloses the existing account. Interruption reveals nothing. Successful discovery persists beyond the rolling journal and night changes. Follow-up controls wait for the current conversation to finish. A cook's supported heard statements are selectable by exact source and recipient; private words need prior actual disclosure. Public coverage clocks and durations use whole minutes; exact HF settlement times remain unchanged. Reading slows service; menus pause.

An existing cook can clear an actual abandoned plated meal for three minutes. That cook leaves production. Completion returns its one plate through the existing washing flow, removing exactly its scheduled fallback. Interruption retains the fallback. No arrival, price, patience, food quantity or no-input rule was retuned. File play preserves an occupied native save byte-for-byte; file progress is retained by exporting before leaving.

Voice request evidence exists in HF4.8.1. Pass has no observed experienced-valence (`felt`) source or request-to-later-outcome link. The public action-settled receipt exposes request/activity/outcome evidence IDs, not experienced valence. Do not derive it from answer, body, approval or private inference. The All/HF4 contract director owns an authority-bound public outcome-to-request evidence route; the games-deferred Pass host owner owns stable request identity/linkage and later adoption. Recheck 2026-10-30. This is a data/contract gap, not an absent API. Group affiliation and individual commitments still do not supply shared obligation, actual satisfier or reassignment; All/HF4 owns that generic contract and evidence-driven attention semantics, recheck 2026-11-03. Keep the last-cook convention and work-interval attention boundary. No click cap or local shared-duty cognition.

Plan and current source/QA/review/delivery receipts: `~/code/.lab-scratch/games-deferred/recovery-pass-followthrough-plan.md` and `recovery-pass-followthrough-report.md`. Canonical inventory/ledger edits belong to root.


## HF 4 port — 2026-10-28

The `pass@19` source uses HF 4.7.0, lab-client 0.5.3 and lab-kit 0.5.21. A none-policy game reached an ending and its complete export matched both cold restore and host replay; HF replay verified the archive. Earlier editions retain the HF 3 runtime. HF 3 shelf passports refuse before claim and remain available as source files. Ordinary request answers do not create promise evidence or directly adjust advising-voice trust in the new edition.

Delivery requires the lane, review, signed source, exact CI and deployment. The owner accepts game readiness separately. A real cross-game shelf journey remains unverified.

## Early-service retest fix — 2026-10-27

New ordinary starts use `pass@18`. Monday through Wednesday each have one early
booking at 18:12 with twelve minutes of patience and two grill portions. The default
grill meal break leaves it waiting; moving that break or arranging cover can save it.
The opening board names the deadline. During service the order names its wait,
unfinished station and payment at risk. A separate board below the kitchen retains
served/left counts and lost meal payments. The closing account has four labelled lines.
Historical `pass@17` and earlier rules remain replayable. Thursday onward retain their
arrival and patience rules. People offers remain reachable before opening and after
service; the focused controls take an offer and verify its retained answer.

Technical done for this increment is focused simulation/replay tests, headless Monday
zero-input control, independent review, signed source, exact green CI, clean managed
deployment and live release verification. The owner accepts readiness at the 2026-11-03
retest. Delivery evidence: `~/code/.lab-scratch/codex/pass-1956.md`.


## Panel fix cycle — 2026-10-27

What remains: the owner deferred new playtests and panel runs. A same-tester retest and the owner’s game-readiness acceptance remain open for review on 2026-11-03. Smaller panel asks F-1960–F-1969 keep their dates in docs/design.md.

The technical delivery artifact is pass@17 deployed from signed source, exact green CI and a clean release manifest. New ordinary games use pass@17 with automatic cast carryover. Earlier notebooks replay their own edition. F-1953–F-1959 cover visible private answers and disabled reasons, closing choice/outcome accounts, a seeded first-night request around 18:30, actual order payments as earned, no-cover pacing, individual cook replies and explicit cover choices. Weekly targets and normal patience remain unchanged.

Gameplay starts and pace choices are public. The menu has a speed picker and a collapsed item beside Lab privacy for copies and the version (“Help and version” since 2026-12-15). Cast controls belong to the central shelf. This supersedes the older gate descriptions below. No new panel or playtest was run. Independent correctness and game-design reviews found and resolved departed-cover restoration, generic closing text and omitted wedding-payment consequences. Final commits, CI and live receipts are recorded in ~/code/.lab-scratch/codex/pass.md.

## Dependency installation — 2026-10-26

The dependency configuration uses pnpm 12.14.0 and shared Node 26.12.0. Install with `pnpm install --frozen-lockfile`; `npm run` still runs existing scripts. `pnpm-lock.yaml` imports the npm lock without intended dependency changes. Overrides and exact native build permissions live in `pnpm-workspace.yaml`. Do not regenerate an npm lock or install a runtime per worktree. Configuration delivery requires the full lane, unchanged raw build outputs against the npm baseline, signed source and exact green CI. This conversion does not deploy the app or establish game-readiness acceptance.

## What remains — 2026-10-25

The owner accepts game readiness and the cast’s effect on play. Owner review is scheduled for 2026-11-03. Technical delivery does not establish that acceptance. Games-deferred owns design, People and Information gameplay panels, and finite receiver work. Friends’ playtests and Show HN stay paused. Director-run lab-panel rounds on HF3 builds are allowed; this documentation task runs no rounds.

## Current SDK source — 2026-10-26

Signed source `6fe7908d1283b7433e83ece22318d3a4e2fcbff4` adopts immutable lab-client
`0.4.11` / lab-kit `0.5.12`, with HF package `3.0.0` / Person engine `2.23.0` unchanged.
Exact CI `40260671307` succeeded. The normal lane passed 385 tests in 43 files;
the reviewed final full WebKit suite passed 121/121 controls. Guarded Cloudflare
deployment `dc0d236f-521c-406c-8962-1c2d56c01489` completed from clean source.
The final delivery receipt and the 02:58Z source-free handoff supersede earlier
pending-live statements. Evidence: `~/code/.lab-scratch/v3/pass-feedback/delivery-receipt.json`
and `report.md`; shared handoff: `~/code/.lab-scratch/hfroad/V3-COORDINATION.md`.

Existing signed-in Chrome read the production release manifest at that exact source,
HF3.0.0 and `dirty:false`. All eight non-HTML public assets matched build bytes;
Cloudflare Fonts rewrote the served HTML, which was not byte-equal to the build.
Fresh production WebKit and existing Chrome on a task-local CSP mirror of the literal
live HTML and exact live JS/CSS passed at 360×690 and 1280×800: labels were visible,
edited first clauses survived change/clear, Submit was reachable at 52px high,
and there was no horizontal overflow. The mirror CSP blocked external fonts/connect;
browser network interception was not independently measured. No browser Submit,
owner-storage action or screenshot occurred. Release worktrees, task branches,
mirror process and task tabs were cleaned up; the viewport was reset.

The original 120/121 UI result and partly unexplained 354px scroll remain historical.
The final test fixture used fixed seed 7 and waited for fonts to be ready. That fixture
correction was not a product font fix and proves no all-seed result. Actual recording-on
chunks, a real server receipt, network persistence, human ownership and the owner’s
readiness acceptance remain unproved. This root-docs update requires its own signed
commit and exact CI, with no app deployment.

The host’s custom ordinary Feedback form uses the shared SDK stopping/confused labels
to prefill the note. Selection sends nothing. Changing or clearing a choice removes only
the exact old label or that label followed by a blank line; an edited first clause stays.
Submit sends the current note and optional verdict. Ordinary Keep a copy of this run,
recording/privacy/sharing and receipt/error paths remain. Mocked note-only transport is
not a production submission receipt or proof of actual recording-on run chunks.
The older signed Rafi artifact and its source stamps remain unchanged.

## Prior app source and deployed receipt — 453be903

Source baseline: signed `453be90356e344bc90508ace10e066baf25519b9` (signature G, Codex trailer), exact CI `40251166453` SUCCESS. App package `0.1.0`; new games `pass@13`; continuation rules `pass-13`; cast chapter `pass-cast/1`. HF package `3.0.0` and Person engine `2.23.0` are separate versions. Immutable lab-client `0.4.10` / lab-kit `0.5.11`, TypeScript `7.0.2` (support: 7+), Node 26, Worker compatibility date `2026-10-25`. These were the pins at this historical checkpoint; the current adopted SDK pins are recorded above. Future HF3.2 candidates do not change the current HF3.0.0/Person2.23.0 pins.

The prior app deployment is Cloudflare `98df70f7-77d9-42ed-9098-d0bf4d79f079`. Its release manifest reports that source, HF3.0.0 and `dirty:false`. The director’s final closure is `<lab-scratch>/v3/pass/director-delivery-verified.json`; the phase history is `v3/pass/report.md` and `STATUS` under the same scratch root. Final closure supersedes older pending paragraphs there. It records 385 unit tests in 43 files and 119 WebKit controls passing. Eight non-HTML public files matched exactly. Cloudflare Fonts transformed the served HTML; it was not byte-equal to the build.

Final checks passed at 360×690, 1280×800, 820×1180 and 1180×820: Chrome used the static manifest and literal served HTML in a mirror with network blocked; WebKit used fresh production contexts. These controls establish neither a complete human journey nor shared browser/server ownership. No owner storage, run, CAS or Submit actions were taken; screenshots: zero. Prior migration worktrees and branches were removed. This later root-documentation change requires its own signed commit and exact CI, but no app redeploy.

## Play, saving and people

[README.md](README.md) describes the four-week campaign, literal controls and framework boundary. The original six-service first playable remains historical in [design](docs/design.md). The dynamic HF footer already credits the framework. No About feature or gameplay panel change is needed here.

The game saves the kitchen itself on the device (since 2026-12-15). Ordinary Feedback offers “Keep a copy of this run”, even with recording off. Gameplay starts are public. “Help and version” in the menu holds the copies and the version. Cast controls live on the central shelf. Recording and linked lab play follow the single Recording switch and the existing notice/privacy policy. Fictional continuity runs automatically and has separate ownership guards. Imported files and Sunday rewinds do not acquire native ownership; replay uses pinned state, not a new shelf read.

Receiving routes remain finite source contracts, not blanket engine support. Current code admits the scoped Neighbours Rafi/Sam engine2.23 route and Good Hands Zeynep engine2.23 agency route with their passport, role and duty guards. Current native Pass daytime engine2.23 return remains unproved/refused. A receiving guard is not evidence that Neighbours adopted the outgoing Pass source.

The signed Rafi outgoing source was regenerated at legal first-service evening minute1390 through the production publication guard. Raw SHA-256: `f8ab39530609e3f47f8c79343a3c088b6074a17434a7a34059352f83a35d1ab8`. Full replay matched. The transport was in memory; no shared browser/server CAS receipt is claimed. Evidence: `v3/pass/outgoing/rafi.json` under the scratch root. Later ordinary Sam645 success does not erase the earlier Sam555 refusal evidence. Keep complete raw people, semantic history and RNG intact.

## Delivery rules

Use managed worktrees and signed commits with the Codex trailer. Fetch/rebase before each push. Before each commit, run `PATH=/opt/homebrew/bin:$PATH npm run check:lane` for lint and typechecking. Do not wait on the shared suite lock. Hosted CI runs the full check, including legacy replay tests. Exact green source and merged-main CI are required before deployment. The normal `npm run deploy` runs the lane, build and Wrangler deploy. Source-only root docs do not redeploy the app during an open round. App delivery, owner acceptance and wider roadmap completion remain separate. Preserve legacy replay tests and the owner policy below.

## Historical handoff body — preserved verbatim, archived 2026-10-25

The following body records earlier checkpoints and instructions. Its version pins, pending delivery statements and no-round instruction describe those checkpoints. The current facts and later director-run HF3 lab-panel policy above take precedence. Original wording is retained, including the six-service history in design and owner records.

# Pass handoff

## What remains

The owner’s play accepts the cast and whether recurrence adds attachment. Owner review is2026-11-03. The delivery artifact is the current deployed kitchen edition, exact current replay and native source-to-target browser receipts. Dynamic CI/deployment/journey status and limitations live in `<lab-scratch>/cast/pass.md`; ledger proposals are in `pass-ledger.md`. Agent controls and telemetry do not establish human recognition or owner acceptance.

## Current kitchen

Pass@13 uses the seven canonical people from the released cast artifact. Fresh profiles include all six traits and ten values. Current supported state takes precedence. Sam18 visits as a paid novice dish trainee; Murat27 is in his earlier grill chapter. `docs/canonical-cast.md` records the exhaustive census, actual choice-dependent disclosures and deferred outcomes.

Fresh Begin awaits the complete allocation’s semantic preflight and atomic expected-head claim. Title entry and Continue do not create chapters. The replay pins source envelopes, life clocks, complete admitted actors and initial claims. Current exports never consult the latest shelf or current time during replay. Old Pass@3–12 exports retain their original rules.

Carried visitors enter employment only after an explicit opening-board offer and their HF decision. They then participate in real service/home routines. Later hiring never advances their old snapshots through unplayed duties. Zeynep retains her sons’21:30–22:10 promise. Family, body, work, project and norm conflicts refuse before admission; unsupported source data stays archived. Native Good Hands baking/cold-food, native kitchen, and duty-free Neighbours Rafi/Sam maps are finite, versioned contracts. Their repair practice stays archived and grants no cooking skill. Their duty-free chapter clock changes labels with zero elapsed body time; family-bearing maps retain their wall-clock windows.

Chef’s recorded release ends actual kitchen employment before an eligible source checkpoint. Unfinished duties are not cleared by projection. Source snapshots/RNG/digests stay in local notebooks. Owned death publishes a terminal closure. Last accepted local receipts remain pinned after reload; file imports and Sunday rewinds never acquire ownership. A stale parent refuses without retrying against a newer head; local export and an explicit alternate played branch remain available.

## Recording authority

Immutable lab-client0.4.6 and lab-kit0.5.6 implement this direction and the later simplify contract. The newer owner direction makes linkage automatic across games on this device whenever recording is on. The first-visit notice covers recording and linkage. One menu switch turns recording on even with DNT/GPC; those signals set the initial default off. Send word has one optional unchecked “Share this run and my play with the lab” checkbox only while recording is off. Submit with it checked enables recording/linkage and sends an available run; unchecked sends the note alone. Old linkage choices migrate silently. No separate continuing-person consent applies, including identity changes and loaded histories. This supersedes the former scoped-linkage-consent contract. Source ownership and browser continuity remain separate from recording. Exact owner authority: `human-framework/docs/owner-directions-2026-10-18.md`,2026-10-23 frictionless feedback.

## Checks and delivery

Use the exact package/lock pins; preserve newer authorized SDK patches. The later owner delivery rule supersedes the historical shared-suite wrapper: run `PATH=/opt/homebrew/bin:$PATH npm run check:lane` without waiting on the suite lock. Hosted CI runs the full check. After exact source and merged-main CI pass, the normal `npm run deploy` runs the lane, build and Wrangler deploy. Commits remain signed. Genuine shared-profile browser journeys require the machine-wide browser lease and restoration of owner data/preferences. No isolated profile or synthetic shelf injection is accepted as live proof.

## Simplify increment, 2026-10-24

Delivery evidence is recorded separately. Owner request: `<lab-scratch>/simplify/owner-request.md`. Evidence: `<lab-scratch>/simplify/workers/pass.md`. Baseline: `6c7337d4a3d90d81ecc7d93d58b11b8055f3adca`. Follow [player text rules](docs/lab/plain-english.md). Owner acceptance of game readiness remains required. Friends’ playtests and Show HN remain paused. No new playtest rounds.

Pass now enables fictional continuity automatically. Ordinary menus offer Resume, Feedback, Full screen, All games, Recording and inline-confirmed New game. Diagnostic starts, imports, continuity controls and exports require exact `?lab=1`. Conversations, work offers and releases remain gameplay in People. The actual SDK notice node mounts in a stable footer below the game so central suppression works across page replacements. New navigation identity applies to future recording; it never merges historical IDs or invents shared fictional history when browser storage blocks the shelf. UI sentence rewrites leave simulation strings and replay rules unchanged. Final CI, clean release and both-engine receipts live in the worker evidence above.


## 2026-10-24 simplify stopped at disk threshold

Goal: finish the owner's15-game simplify direction in `<lab-scratch>/simplify/owner-request.md`. Technical done is reviewed source, signed/rebased commits, exact green CI, fresh clean deployment and both-engine four-size live checks; the owner accepts game readiness.

### Done and verified

- source head 4f6aa084580a4284a0536d187a4dad5f9ca21af1 has signature G. Central9b55b61 and Pass a4f69da have task live receipts; this repo's exact state is recorded in `<lab-scratch>/simplify/report.md`.

### Done but unchecked

- interrupted task working changes may be uncommitted; review the saved diff and source-specific CI/live gaps before any completion claim. Murmur's current committed CI is red.

### Untouched

- eight queued game repos; Glance reached worktree setup only. Full15-game delivery and owner readiness are not complete.

The disk guard measured 4.63 GiB (<owner 5 GB stop rule) and stopped task workers by exact PID. No implementation restart occurred. Preserve this source worktree and owner files. On explicit resume, first verify disk headroom, read the report/STOP-DISK.md, then resume THIS source session 01a16f07-6b67-72a2-bb6d-6bac5b58a5d9 rather than creating a duplicate writer. Required Node>=24/PATH, check:lane, signed Codex trailer, origin rebase, exact green CI and fresh latest-origin deploy rules still apply. No new playtest round or culture change is authorized.

Next executable read: `cat "$LAB_SCRATCH/simplify/report.md"`. Reports/registry/queue/baselines and all saved session IDs are in that directory. The only post-stop repo write is this handoff bookkeeping; no new implementation or commit was made.

## 2026-10-24 owner resume and final source follow-up

The owner explicitly resumed work after clearing the disk stop. Archived stop files are historical. Current exact STOP-DISK.md or STOP-USAGE.md still stops work. The owner now requires removal of this clean merged simplify source worktree after exact green CI, and removal of its fresh deployment tree after verified live delivery. Evidence remains outside the trees in workers/pass.md. Setting worktrees and all unrelated trees are excluded.

Final follow-up makes ordinary failed-start and failed-load instructions literal, hides SDK diagnostics unless lab=1, preserves saves on failed admission, and keeps technical details in logs. The display layer describes working at a station literally. Tickets reserve their full promise text, replies show complete sentences, and legacy cooking controls retain space above the notice footer. The legacy party fixture explicitly pins pass@9; current-edition party coverage stays separate. No simulation source or replay rules changed. One independent review was already completed; no extra review or playtest round is authorized.


## 2026-10-24 compact shared footer adoption

Kit0.5.7 replaces0.5.6; client0.4.6 and HF/engine pins remain unchanged. Pass mounts the same asynchronously suppressed shared notice node in its stable footer. Obsolete local12px font, wrapper padding and button-removal overrides are removed. The17px game root is normalized only for the notice font and horizontal inset; enlarged root text still grows and wraps. Normal360px disclosure must fit one full line at>=14px with node and wrapper<=40px; enlarged text wraps without clipping. Existing reviewed game copy/rules/controls and cultural terms remain unchanged. Evidence and delivery receipts remain in workers/pass.md. No extra review or playtest round.

## 2026-10-25 plain English at source

All player-visible English in `src/sim` and `src/ui` was rewritten in place into complete plain sentences (pilot for other games). Replay pins now hash state with prose blanked (`test/hash.ts`); the fixtures' hashes were regenerated from the pre-rewrite code, so the legacy tests still prove the rules are unchanged. HF `label:` values stay as recorded. Saves replay from seed and inputs, so existing saves continue; no edition bump. Old exported files fail the lab-only import check (its fingerprint includes report and quit wording) and are refused with a start-fresh message. The display lookup table shrank to money and the HF prayer label. Report: `<lab-scratch>/plain2/pass-report.md`.

## 2026-10-25 published HF plain narration adoption

HF is pinned exactly to 2.21.0, including the lab client's dependency through a host override. Every current fresh kitchen, chef and canonical actor opts into persisted plain narration. Saves/exports pin the host narration choice; absence preserves historical narration. Historical edition simulations retain their old default. Loaded chapter actors retain their pinned lexicon. No new faculty is enabled.

The 42-run before/after proof preserves semantic line history, RNG and mechanical state. Only identified narration fields and version/opt-in metadata are excluded; `missed` intention sentinels and action labels remain exact. Focused upgrade fixtures and replay tests live in `test/hf-plain.test.ts`. Delivery, review, CI and live evidence: `<lab-scratch>/hfadopt/pass-report.md`. The owner still accepts readiness; no new player playtest was run.

The pre-delivery coordinator audit found current outgoing 2.21.0 envelopes rejected by historical-only native gates. Four real current projection regressions reproduced the failure. The finite adapters now admit exactly 2.17.0 and 2.21.0 with all existing map/rules/identity/duty checks. Snapshot validation remains in HF. Final commit/CI/live receipts supersede the first adoption commit in the external report.

## 2026-10-30 combined reader candidate follow-up

The speech highlight timer can expire after the public file chooser replaces the service view. `drawSheet` now returns when that view has no sheet. Highlight timing and simulation remain unchanged. The browser regression advances the real highlight timer after public navigation; both current-file viewport controls also require zero page errors. Combined patch, hashes, backups and RED/GREEN logs are in `~/code/.lab-scratch/games-deferred/resume-pass-reader-combined-report.md` and its JSON proof. Root owns independent combined review and release; this tree remains uncommitted.

## CLARITY tutorial candidate — 2026-11-05

Remaining: exact reviewed PR, green CI, merge and verified clean deployment; owner readiness acceptance remains separate. The first-minute guide uses actual station/break/cover proposals and cook requests, waits for the requested answer, and offers Skip and menu replay. It has a no-body-reading browser check and one synthetic Terra skim tester with retest. See [the playtest record](docs/playtests/2026-11-05-clarity.md). The optional first-party start timeout is a separate unconfirmed performance observation for 2026-11-24; no general speed claim follows.

## Clarity renderer correction — 2026-11-05

Remaining: final exact hosted review, green source and main CI, normal clean deployment and live proof. Combined HF4.17 candidate now passes16 Chromium and16 WebKit controls at the four owner sizes, including actual native closing-time recovery and Resume targeting. The isolated phase control alone did not prove the real evening transition; source review and a red native-close test found and corrected the missing renderer call. Current-person envelopes now inherit the actual projected engine stamp;12 cast/write-gate controls pass with production guards and historical fixtures unchanged. Owner readiness remains separate.

## Clarity viewport follow-up candidate — 2026-11-05

At source submission, remaining gates are exact reviewed follow-up PR, green source and main CI, fresh clean deployment and live viewport proof. Final viewport source passes18 Chromium and18 WebKit controls at the four owner sizes; precommit lane passes with28 existing warnings. Same-tester phone retests confirm the final one-column job layout retains the forecast and visible prompt; source review rejected a temporary candidate that hid forecasts. A real speech-highlight callback RED/GREEN control also caught a direct redraw that removed the guide, now corrected. PR26 was merged and deployed at28cf1d47fd42aca0cb3b84f9c2801de6813ccd6d with HF4.17 and dirty:false. Its live reachability check missed prompts below the fold; visual inspection found that defect, so the tutorial is not complete. This bounded follow-up starts from e856908 (including the intervening documentation merge). See the playtest record for the evidence correction. Owner readiness remains separate.

Hosted PR28 review also caught job-button replacement during redraw. Actual timer-callback focus checks failed for the job node and Skip, then passed after excluding the guide from panel reconciliation and restoring tutorial-control focus. All18 Chromium and18 WebKit controls pass after this correction. Source CI caught a resize-hook browser-global assumption in headless UI imports; the hook now uses the document window when available, and both existing save-format tests pass. Fresh exact-head review and CI remain required.
