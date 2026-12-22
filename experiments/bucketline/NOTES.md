# Bucket Line · campaign and village · 2026-12-22

The owner finished all five original villages and said “It's fun. Let's push it through our full treatment so it's much more fun and the puzzles are ordered by difficulty and there are more gameplay elements and gamification and things to do besides the missions, etc. all that.”
Round one ordered the fires. Round two adds a village and Dry season. No human play of round two is known.

## Campaign

Run `node experiments/bucketline/check.mjs` on Node 26.12.0.
`node experiments/bucketline/measure-check.mjs` runs the same table with
every opening order repeated on every seed. CI repeats them on seeds 1–3. All 537,000 fixed-order trials lost.
Seeds 1–200, plain buckets, same boards for all policies. Rates are percentages.
Heat is mean accumulated heat on careful wins. The last column is a seed on
which careful earned all three goals together. Each goal must also be missed
on at least one careful **win**. Replaying wins accumulates goals.

| Fire | Chapter | Lesson | First legal | Fire only | Careful | Heat | Difficulty | All three |
|---|---|---|---:|---:|---:|---:|---:|---:|
| buckets | spring | line | 0.0 | 50.0 | 100.0 | 23.5 | 17.2 | 10 |
| pasture | spring | goat | 0.0 | 10.5 | 100.0 | 33.0 | 29.0 | 5 |
| orchard | spring | shed | 0.0 | 7.0 | 100.0 | 33.2 | 29.9 | 4 |
| pass | ridge | wind | 0.0 | 8.5 | 100.0 | 33.4 | 29.6 | 5 |
| oath | ridge | promise | 0.0 | 10.5 | 100.0 | 32.8 | 28.9 | 69 |
| crest | ridge | – | 0.0 | 7.0 | 99.5 | 51.5 | 34.0 | 14 |
| crust | salt | well | 0.0 | 2.0 | 93.5 | 52.2 | 41.4 | 8 |
| ford | salt | river | 0.0 | 2.5 | 90.5 | 67.4 | 47.4 | 17 |
| marsh | salt | – | 0.0 | 5.5 | 90.0 | 71.5 | 47.9 | 4 |
| clay | kiln | kiln | 0.0 | 6.0 | 91.5 | 73.4 | 46.7 | 85 |
| bricks | kiln | – | 0.0 | 6.0 | 85.5 | 74.6 | 52.9 | 13 |
| furnace | kiln | – | 0.0 | 2.0 | 85.5 | 71.3 | 53.3 | 53 |
| jetty | cape | cape | 0.0 | 1.0 | 73.5 | 84.5 | 68.1 | 43 |
| beacon | cape | – | 0.0 | 0.5 | 70.5 | 93.0 | 73.0 | 8 |
| squall | cape | – | 0.0 | 0.5 | 66.5 | 94.5 | 77.3 | 6 |

Difficulty = careful loss % + ¼ fire-only loss % + heat / 5. Failures
dominate. Heat separates wins that needed more turns under fire.
No fire may fall more than 3 points below **any** earlier one. The largest
drop was 1.2 rounded. CI also tries the last fire before the first and must fail.
First legal must lose ≥70%, careful must win ≥55% and beat fire only by
≥20 points on each fire. Require ≥95% careful on the first three and
55–75% on the last three. All 3,000 openings had a counteroffer.

Both planners see the next shift's fire, stamina, water, wind and embers.
Fire only assumes assent. Careful scores HF's actual offers and values a
rescue, spares, trust and keeping a promise. Both execute through HF.
A fixed order can cool only the target and the selected neighbours' homes.
Even three people leave at least two roofs untouched. Every roof starts
burning or takes a scheduled hit by turn 6. Untouched roofs cannot go out
without falling. The repetition test rests whenever the order is unavailable.

## Matched trials

Switch off only the named rule at its introduction and rerun careful.
Changed means a different order sequence. Uses count games with an actual
effect. All four off runs had zero uses.

| Rule | Changed / 200 | Uses | Wins on / off | Decision |
|---|---:|---:|---:|---|
| Goat | 200 | 15 | 200 / 200 | Send the owner to rescue now or let others put out the fire and release the owner for the line. |
| Shed | 200 | 200 | 200 / 200 | Spend the one firebreak and one trust to stop sparks both ways at one roof. |
| Promise | 24 | 24 | 200 / 200 | Borrow the hottest other home's owner, then cool their roof next turn or lose their trust. |
| River | 195 | 32 | 181 / 145 | Spend the one boat on three willing carriers for 10 cooling without well water. A failed trip still costs the boat and energy. |

HF 4.17.0 evaluates every ask in people.js, with caching for identical independent asks.
The adapter verifies the start request. Rebuild with `node experiments/bucketline/hf/build-hf.mjs`
after the frozen install. The bundle retains the HF and fdlibm notices.

## State and compatibility

- campaign.js sets rules, goals and waves. Peak heat rounds toward(5,9,grade(index,7)) to 5–8.
  Water lands before spread at 6, then growth. Ruin at 11. Last embers on turn 10.
  Lose two houses or leave fire after turn 14 and lose.
- progress.js keeps bucketline:brigade v1. unlocked counts villages. Gear follows fires 3, 6, 9.
  Each village win credits its chapter opener with no invented goals. Restore recovers unlocks
  from chapter finales before checking gear. fires maps ids to goals. Only finite scores survive.
- current and last hold village and daily records. campaignCurrent and campaignLast add fireId
  and optional prep. The menu offers both pairs by name. Orders remain arrays with optional job
  and third carrier. Retry keeps the seed. The first order marks seenRules. Previews never do.
- Score adds 1,000 for winning, 200 per standing house, 15 per unused turn, 5 per trust
  and 3 per water, less accumulated heat. Demolition and promise changes apply before clamping.
- The UTC daily uses the original rules. `node experiments/bucketline/daily-check.mjs --origin`
  matched origin/main at eed9ea0b on January 2027 and five legacy games. All 36 boards,
  two policies each, orders, per-turn scores and final JSON replays matched. CI pins the digest.

## Village · round two · 2026-12-22

GPT-6 built the rules, measurements and page. A second GPT-6 session wrote stories.js.
A third reviewed the Node rules. No browser, PR, push or deployment this round.

- community.js replays actual dispatches. Refusal means a selected neighbour countered.
  Collapse means energy reached zero. Each person keeps counts, outstanding repairs and a line
  from a recorded event. The story has three visits and one independent event per neighbour.
  HF still decides. The ledger keeps pages from past seasons. Each season starts fresh.
- Taste choices for Adam include EVENINGS = 2, no banking. One free thank-you to a helper.
  A visit or thanks gives +1, repairing that person's house and shed together gives +2.
  Standing starts at 2/4. Rescue and kept word give +1, a lost house or broken word costs 2,
  a lost goat, shed or exhaustion costs 1 (once per fire for exhaustion). See returnHome.
- One rotating first watch (firstWatch in sim.js). Only that person's standing changes trust,
  by at most one point, clamped to 1–2. One trial allowing 0–3 gave 77% at Jetty, above 75%.
  check.mjs runs the original gate on 200 seeds per fire at standing 0, 2 and 4, plain gear,
  no works or drill. All passed. Careful wins at Jetty / Beacon / Squall were respectively
  72.5 / 68.5 / 63%, 73.5 / 70.5 / 66.5%, 73.5 / 73 / 70.5%. The opener trio stayed at 100%.
- Each permanent work costs both evenings, alongside the original gear. Well adds one water
  and one capacity, tower subtracts one peak heat, bell adds one energy up to cap.
  One evening drills the next brigade for +1 on its first short relay. Turn one alone
  wasted the bonus on most boards. Daily boards ignore preparations and leave drills intact.
- ledger.js has 12 goals and rank thresholds 0/3/6/9/12. Chapter goals take three ordered wins
  without a loss. Only recorded daily wins count. A missed UTC day resets only the current count.

### Matched bots · village-check.mjs

60 sets of 15 boards (seeds 1–900 in order), one careful attempt per fire even after losses.
The table reports mean game score per fire, win rate and sets won outright on total points.
Same gear, all spending through spend(). A player normally retries a loss before advancing.

| Priority after thanking | Points | Won % | Outright |
|---|---:|---:|---:|
| Nothing, even skip thanks | 2136.16 | 90.56 | 1 |
| Thanks only | 2134.19 | 90.33 | 2 |
| Well first, then tower and bell, drill before repairs | 2225.49 | 96.22 | 8 |
| Tower first, then bell and well, drill before repairs | 2225.36 | 96.22 | 3 |
| Repairs first, bell, well, tower, drill, visits | 2224.36 | 96.11 | 11 |
| Repairs and visits before drills, no works | 2170.01 | 93.00 | 7 |
| Well first, repairs and visits before drills | 2210.79 | 95.44 | 12 |
| Well first, drill and visits before repairs | 2229.70 | 96.56 | 13 |

The first three building policies finish within 1.14 points. Each wins some sets outright.
Works plus drills are strong. This tests those policies, not all possible play.
Dry season takes every second campaign fire (stride 2), then new Squall seeds indefinitely.
An unrepaired ruin still counts toward two. First defeat ends the run. Both bots use the
repairs-first bell policy on the same 60 starting seeds. Careful survived 14.67 fires on
average and fire-only 0.55. season.js reconstructs the whole run from seed, moves and choices.
Every final state matched JSON replay. Only the latest season log stays on the device.

### Recovery and remaining checks

`node experiments/bucketline/check.mjs --origin` includes regression-check.mjs. It loads
the earliest page (d121db7a) from Git, shows a stale write erasing the campaign, and tests
both storage-event repair and alternating writes without notification. Two new tabs also
contest one budget and checkpoint. community-check.mjs covers malformed fields, losses,
individual memories, stories, chapter conditions, streaks, gear and replay.
storage.js reads before updating bucketline:brigade v1. Revisions protect the new fields.
A page running old code alone after all new tabs close can overwrite the only key.
localStorage has no atomic compare-and-swap. Simultaneous writes remain unverified.

The six roofs still share one layout. Late seasons repeat one ruleset. No human has judged
the budget, story timing, Turkish copy or real difficulty. Node DOM doubles passed both
languages including auto, spending, reload and replay. Run `node experiments/kit/check/phone.mjs bucketline`
and check `?auto=1` and `?auto=1&lang=tr` for body[data-auto=won]. At 390 px check both
languages, focus order, screen reader labels, scrolling, double strikes, three carriers,
resume, two live tabs, WebGL, audio, recording and console errors.
