# Lane B · Measure the other voice

Dilan can follow the other voice against your advice. The owner’s recording contains two such choices, and Halil’s month has no separate pencil score or trust meter.

## The owner’s run

The 0.15.0 export has 63 inputs and ends Saturday of week two. The local Lab cache had 60 complete snapshots for the seed and reached the same endpoint. The export marks a loaded cast chapter and omits its data. The local-cast replay applied all 63 inputs, reached the exact recorded minute, matched all ten promise receipts and found the scene, pencil and outcome lines for 51 of 52 cards in the supplied transcript. The second Saturday is reconstructed. Week three’s owner inputs and pages are unavailable.

| Week | Cards | Your way | Both agreed | Pencil’s way | Own | Borrowed voice | Kept/missed | Saturday trust, you/pencil |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| 1 | 28 | 26 | 0 | 2 | 0 | 0 | 10/1 | .696/.620 |
| 2 | 24 | 17 | 3 | 3 | 0 | 1 | 10/0 | .667/.621 |

On a direct disagreement, the pencil won **0/24 in week one and 2/18 in week two**. Monday she set the unsigned letter aside. Wednesday she said the food was nice. Both holds came after the two-hold limit and resolved as taps. All other 46 suggestions landed, including nine whispers and 13 effective holds. The other three pencil outcomes followed silence. Ordinary options in the reconstruction were **104/137 willing, 28 hold-only, five against**. All ten Whisper buttons said willing. Two supplied screen captures show five willing labels across two cards. The recordings do not contain per-option labels. Borrowed pencil speech follows different rules, so its one win on silence is separate.

| Trust, you/pencil | Monday | Tuesday | Wednesday | Thursday | Friday | Saturday |
|---|---|---|---|---|---|---|
| Week 1 | .564/.606 | .585/.605 | .618/.605 | .671/.613 | .693/.620 | .696/.620 |
| Week 2 | .643/.623 | .644/.613 | .644/.616 | .656/.621 | .667/.621 | .667/.621 |

Dilan card audit (not kept) · Replay data (not kept) · Saturday pages (not kept)

## Dilan policies

Seven policies finished all three weeks on the same 20 local-cast seeds (1000–1019). Each row pools the shown cards across those seeds. Full results and daily trust curves (not kept) · Per-seed data (not kept) First means the literal first displayed option. Against chooses the first opposing option. Random samples taps, whispers, holds and quiet. Naive samples offered taps and whispers. Contrarian taps the least willing option, with ties in display order. Thoughtful prefers a willing opposing tap, then a willing whisper or useful hold, then an opposing tap.

Attribution uses the selected option. Sharing a choice counts as agreement. Direct disagreement excludes borrowed speech. `src/sim/hf4-moment.ts` enters borrowed speech as your voice on a quiet card and suppresses it when you speak. `src/sim/edition.ts` sets `TAP` at .8/.9/1 by trust, `LATER_TAP` at .7/.6, and `STRENGTHS` at .85 hold, two holds per day, .7 default pull, .2 tired bonus, .1 second-week bonus and .75 final pull multiplier. `src/sim/game-hf4.ts` sets `BORROW_FROM` at .55 and weighs advice at evening through `SECOND_THOUGHT` (.35) and `WRONG` (.15). HF 4.17 multiplies suggestion strength by voice trust and an appeal factor. The second-week pencil bonus disappears in week three.

| Policy | Pencil wins W1 | W2 | W3 |
|---|---:|---:|---:|
| First ordinary option | 10.7% | 24.3% | 27.3% |
| Against the pencil | 11.4% | 19.0% | 1.6% |
| Random | 26.6% | 39.1% | 23.4% |
| Always quiet | 85.7% | 95.0% | 69.3% |
| Naive newcomer | 16.5% | 38.3% | 21.4% |
| Least willing | 29.5% | 49.3% | 30.0% |
| Reads willingness | 1.2% | 11.7% | 0.0% |

The second week has the most tension. The forecast-reading policy lost 11.7% of direct disagreements in week two and none in week three (0/440). All 20 of its third weeks held together. Random play slipped in 10/20 second weeks and still gave the pencil 23.4% of third-week cards.

### Retune estimates

Each probe changes one knob immediately before each of the owner’s 52 reconstructed choices, keeping the incoming state and recorded move fixed. These are immediate effects. Later cards in a whole retuned run can differ.

| Change | Pencil wins W1 | Pencil wins W2 | Your suggestion lands W1/W2 |
|---|---:|---:|---:|
| Baseline | 2/28 | 3/24 | 26/28 · 20/24 |
| `pullMultiplier` .75 → 1 | 5/28 | 6/24 | 23/28 · 17/24 |
| `tiredPull` .20 → .45 | 2/28 | 3/24 | 26/28 · 20/24 |

Removing the multiplier reverses defending Ece and the second Saturday’s offer. The fatigue increase leaves every measured choice unchanged. The cap in `pullFor` limits the boost.

## Halil

The pencil supplies the default line. Refusal or leaving an action undone is the measured proxy for its way. The clinic nurse still comes on the default branch. Some quiet moves teach a habit even when the action goes undone that day. Against, first, naive and contrarian all map to “say whenever possible” because the two wordings signal the same move.

| Policy | Default, all 25 scenes | Default, decision cards only | Speech refused | Evening trust | Closing table |
|---|---:|---:|---:|---|---|
| Speak when offered | 20.0% | 20.0% | 20.0% | 5/6/7/8/9 | Three places |
| Random legal move | 48.0% | 55.1% | 30.3% | 3.06/2.76/2.66/2.80/3.13 | Three 46.74%, two 36.31%, none 16.95% |
| Always quiet | 100% | 100% | — | 4/4/4/4/4 | No places laid |
| Mostly quiet, reads cues | 24.0% | 42.9% | 0/5 | 5/6/7/8/9 | Three places |

All **12** closing prose variants are reachable across **434,759,384** distinct rule paths, or **958,039,200** input paths if alternate wording counts separately. There are 96 reachable five-scene Eid profiles. Random play yields 0–5 autonomous Eid actions with probabilities 6.32%, 21.34%, 39.46%, 27.91%, 4.90% and 0.06%. Speak yields three, mostly quiet five, silence zero. `src/campaign/halil/rules.ts` drives this through `CARD_RULES` gaps and alone thresholds, `WORDS` (5/4/3/2/1), and `LATE_FROM` (3). The first voluntary success adds one trust each day. Insisting costs two trust.

| Last page under random play | Clinic note found, cloth mentioned | Note found, no cloth line | No note line, cloth mentioned | No note or cloth line |
|---|---:|---:|---:|---:|
| Three places | 16.71% | 18.41% | 6.66% | 4.96% |
| Two places | 13.38% | 13.24% | 5.71% | 3.98% |
| No places laid | 5.64% | 8.20% | 1.72% | 1.39% |

Halil enumeration and ending witnesses (not kept) · Speak transcript (not kept) · Mostly quiet transcript (not kept) · All four call paths (not kept)

## Delivery and checks

The measurement scripts are in `games/murmur/scripts/measure/` at checkout `02eac8b3`. All game source files are unchanged. Reports and generated data are in the lane state folder. The lane lint and typecheck passed. Four focused presentation, Halil and call files passed all 41 tests. The fast sampler matched a stock clock, full-history control for all three weeks of seed 1000 against the pencil. Browser rendering remains for the lead to verify, if needed, with `test/halil-browser.test.ts`, `test/call-browser.test.ts` and `test/round1b-recap-browser.test.ts`. No tuning or story variants implemented. A balance change belongs in a new edition.
# Dilan policy measurements

Card shares use all shown cards. Opposed losses use only direct disagreements with the unborrowed other voice. Player advice counts when the option chosen matches it, including agreement. Ending counts are per seed. Promises pool all seeds in each row.

| Policy | Week | Seeds/cards | Other voice | Advice landed | Opposed losses | Kept/missed | Week standing | Saturday choice |
|---|---:|---:|---:|---:|---:|---:|---|---|
| Against the other voice | 1 | 20/580 | 11.4% | 88.6% | 11.9% | 200/20 | kept 20 | send note 20 |
| Against the other voice | 2 | 20/441 | 19.0% | 81.0% | 20.6% | 184/36 | kept 20 | write to Ece 20 |
| Against the other voice | 3 | 20/440 | 1.6% | 98.4% | 1.6% | 220/0 | kept 20 | send note 20 |
| Contrarian (least willing) | 1 | 20/560 | 29.5% | 70.5% | 33.0% | 135/85 | kept 15, slipped 5 | send note 20 |
| Contrarian (least willing) | 2 | 20/420 | 49.3% | 50.2% | 56.1% | 144/76 | kept 13, slipped 7 | write to Ece 11, leave phone down 9 |
| Contrarian (least willing) | 3 | 20/440 | 30.0% | 65.5% | 33.0% | 220/0 | kept 20 | keep note 20 |
| First option | 1 | 20/560 | 10.7% | 89.3% | 12.5% | 200/20 | kept 20 | send note 20 |
| First option | 2 | 20/420 | 24.3% | 75.7% | 37.4% | 160/60 | kept 20 | write to Ece 18, leave phone down 2 |
| First option | 3 | 20/440 | 27.3% | 68.2% | 30.0% | 220/0 | kept 20 | keep note 20 |
| Naive newcomer | 1 | 20/552 | 16.5% | 82.2% | 26.0% | 116/104 | kept 6, slipped 14 | call Mum 11, delete note 4, send note 5 |
| Naive newcomer | 2 | 20/410 | 38.3% | 58.0% | 65.4% | 110/108 | kept 6, slipped 14 | write to Ece 7, leave phone down 10, offer Ece practice 3 |
| Naive newcomer | 3 | 20/440 | 21.4% | 73.9% | 37.5% | 139/62 | kept 19, slipped 1 | keep note 20 |
| Always quiet | 1 | 20/560 | 85.7% | 0.0% | — | 73/147 | slipped 20 | send note 20 |
| Always quiet | 2 | 20/400 | 95.0% | 0.0% | — | 80/140 | slipped 20 | leave phone down 20 |
| Always quiet | 3 | 20/440 | 69.3% | 0.0% | — | 115/85 | kept 15, slipped 5 | keep note 20 |
| Random (including holds and quiet) | 1 | 20/548 | 26.6% | 69.0% | 19.4% | 112/108 | kept 4, slipped 16 | call Mum 2, delete note 7, send note 11 |
| Random (including holds and quiet) | 2 | 20/414 | 39.1% | 57.7% | 44.4% | 109/97 | kept 10, slipped 10 | write to Ece 5, leave phone down 10, offer Ece practice 5 |
| Random (including holds and quiet) | 3 | 20/440 | 23.4% | 67.0% | 21.2% | 138/68 | kept 16, slipped 4 | keep note 16, revise and send note 4 |
| Thoughtful (reads willingness) | 1 | 20/580 | 1.2% | 98.8% | 1.2% | 200/20 | kept 20 | send note 20 |
| Thoughtful (reads willingness) | 2 | 20/453 | 11.7% | 88.3% | 11.7% | 207/13 | kept 20 | write to Ece 20 |
| Thoughtful (reads willingness) | 3 | 20/440 | 0.0% | 100.0% | 0.0% | 220/0 | kept 20 | revise and send note 20 |

Mean trust is shown as player/other. Monday–Friday are evening measurements.

| Policy | Week | Monday | Tuesday | Wednesday | Thursday | Friday | Saturday |
|---|---:|---:|---:|---:|---:|---:|---:|
| Against the other voice | 1 | 0.560/0.606 | 0.578/0.606 | 0.620/0.606 | 0.607/0.614 | 0.657/0.615 | 0.664/0.615 |
| Against the other voice | 2 | 0.674/0.615 | 0.668/0.616 | 0.689/0.614 | 0.705/0.614 | 0.712/0.611 | 0.714/0.611 |
| Against the other voice | 3 | 0.728/0.612 | 0.737/0.612 | 0.752/0.612 | 0.761/0.612 | 0.772/0.612 | 0.773/0.612 |
| Contrarian (least willing) | 1 | 0.507/0.608 | 0.531/0.622 | 0.551/0.625 | 0.609/0.653 | 0.645/0.662 | 0.652/0.662 |
| Contrarian (least willing) | 2 | 0.661/0.662 | 0.608/0.652 | 0.627/0.650 | 0.637/0.652 | 0.651/0.661 | 0.652/0.662 |
| Contrarian (least willing) | 3 | 0.666/0.664 | 0.671/0.667 | 0.680/0.668 | 0.685/0.670 | 0.697/0.671 | 0.697/0.672 |
| First option | 1 | 0.532/0.610 | 0.554/0.609 | 0.589/0.610 | 0.582/0.618 | 0.608/0.627 | 0.616/0.627 |
| First option | 2 | 0.626/0.628 | 0.578/0.619 | 0.605/0.617 | 0.622/0.620 | 0.640/0.625 | 0.642/0.625 |
| First option | 3 | 0.656/0.627 | 0.664/0.628 | 0.671/0.629 | 0.676/0.632 | 0.688/0.633 | 0.688/0.634 |
| Naive newcomer | 1 | 0.486/0.609 | 0.479/0.617 | 0.500/0.619 | 0.505/0.642 | 0.515/0.646 | 0.522/0.646 |
| Naive newcomer | 2 | 0.519/0.646 | 0.512/0.646 | 0.505/0.647 | 0.505/0.648 | 0.492/0.650 | 0.494/0.651 |
| Naive newcomer | 3 | 0.481/0.653 | 0.480/0.656 | 0.485/0.658 | 0.482/0.660 | 0.482/0.661 | 0.484/0.663 |
| Always quiet | 1 | 0.500/0.616 | 0.500/0.607 | 0.500/0.609 | 0.500/0.638 | 0.500/0.637 | 0.500/0.637 |
| Always quiet | 2 | 0.500/0.637 | 0.500/0.644 | 0.500/0.647 | 0.500/0.647 | 0.500/0.662 | 0.500/0.664 |
| Always quiet | 3 | 0.500/0.665 | 0.500/0.668 | 0.500/0.670 | 0.500/0.671 | 0.500/0.673 | 0.500/0.674 |
| Random (including holds and quiet) | 1 | 0.472/0.607 | 0.453/0.613 | 0.449/0.615 | 0.441/0.640 | 0.445/0.645 | 0.445/0.645 |
| Random (including holds and quiet) | 2 | 0.438/0.646 | 0.430/0.642 | 0.413/0.640 | 0.413/0.641 | 0.407/0.648 | 0.407/0.648 |
| Random (including holds and quiet) | 3 | 0.396/0.651 | 0.390/0.653 | 0.393/0.655 | 0.391/0.657 | 0.387/0.659 | 0.388/0.661 |
| Thoughtful (reads willingness) | 1 | 0.474/0.600 | 0.509/0.600 | 0.556/0.600 | 0.550/0.622 | 0.590/0.623 | 0.598/0.623 |
| Thoughtful (reads willingness) | 2 | 0.572/0.624 | 0.563/0.624 | 0.564/0.626 | 0.577/0.626 | 0.589/0.626 | 0.592/0.626 |
| Thoughtful (reads willingness) | 3 | 0.603/0.626 | 0.610/0.626 | 0.632/0.626 | 0.646/0.626 | 0.662/0.626 | 0.664/0.626 |
