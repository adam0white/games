# Bucket Line · campaign · 2026-12-22

The owner finished all five original villages and said “It's fun. Let's push it through our full treatment so it's much more fun and the puzzles are ordered by difficulty and there are more gameplay elements and gamification and things to do besides the missions, etc. all that.”
Round one covers the game. No person has played these 15 fires yet.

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

HF 4.17.0 evaluates every ask in people.js. An owner's trust, fatigue,
threat to their home and duty to an animal change the offer. The game
applies the chosen action and remembers obligations. The adapter checks
that each decision matches its start request. Identical independent asks
share a cache. Rebuild with `node experiments/bucketline/hf/build-hf.mjs`
after the frozen install. The bundle retains the HF and fdlibm notices.

## State and compatibility

- campaign.js owns the order, extra ember waves, rules and goals. Peak opening
  heat rounds toward(5,9,grade(index,7)) to 5–8. Ridge turns the wind,
  Salt halves replenishment, Kiln adds double strikes, Cape spreads both ways.
  Water lands before spread, then fires grow. Spread at 6, ruin at 11.
  Lose two houses or leave fire after turn 14 and lose. Last embers on turn 10.
- progress.js reads bucketline:brigade v1. unlocked still counts villages.
  New players earn the existing gear after fires 3, 6 and 9. Each old victory
  credits its chapter opener with no invented goals. A five-village save has
  five credited fires and five more available. fires maps ids to earned goals.
  Every restore credits missing openers and recovers unlocks from chapter
  finales before checking gear. Only finite scores survive.
- current and last remain village and daily records. campaignCurrent and
  campaignLast add fireId to the v1 setup under the same storage key.
  When both exist, the menu offers both by name. Raw orders stay arrays,
  with an optional job and third carrier. Retry uses the same seed.
  Without fireId the original village rules apply. UTC dailies always use them.
  Score adds 1,000 for winning, 200 per standing house, 15 per unused turn,
  5 per trust and 3 per water, less accumulated heat.
- seenRules tracks mechanics after the first order. Previewing a map or
  replay leaves their first-turn tips available. Demolition costs one
  trust even when the same order keeps a promise. Apply both before clamping.
- `node experiments/bucketline/check.mjs --origin` runs the Node page tests
  with the village page from Git. regression-check.mjs shares JSON storage
  between both pages and tests Pasture, Oath and a Willow Spring win.
- `node experiments/bucketline/daily-check.mjs --origin` compared January
  2027 and five legacy games directly to origin/main at 38cef969 and again at efe24a8a.
  36 boards, two policies each, all orders, scores per turn and final replay
  states matched. CI pins the digest so shallow clones need no remote.

## Tried and dropped · limits

- Two spares in the opener gave no perfect careful win in 200. One gives 25.
  A late ember on Marsh pushed its difficulty to 51.6 before Clay's 46.7.
  Removed it. Beacon at 77% needed one more ember, now on turn 5.
- Six homes still share one layout. Middle fires cluster. The goat, shed
  and promise change orders more than wins at introduction. The one-turn
  bot often lets others cool the goat's roof. Human difficulty and fun remain unknown.
- A Node DOM run clicked all 15 witness solutions in Turkish, resumed after turn 2, replayed each result and read all 45 goals from storage. English and Turkish auto won the opener. No browser used.
  Run `node experiments/kit/check/phone.mjs bucketline` and check
  /bucketline/?auto=1 with English and &lang=tr for body[data-auto=won].
  At 390 px check long offers, labels on double strikes, three carriers,
  screens after a reload, WebGL, audio and the console. Check live recording
  separately. No Worker or deployment changes in this round.
