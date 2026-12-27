# The Night Watch · Why the thaw experiment kept ordinary days

27 December 2026 · `lab-x301`

Keep ordinary days in Watch. A proposed schedule predicted work between scenes.
At the second winter’s first dusk, three residents exceeded the allowed 0.05
difference in sling competence. All three chose extra sling practice in autumn,
after ordinary decisions resumed. Their first different choice came much earlier.

## What the residents chose

Each pair resumed the same thaw save with the [headless Keeper](../test/watch/years.ts).
For every daytime decision, we matched a proposed offer to the chosen action,
its accepted start and a completion 900 minutes later. We paired completed
activities by Watch year day after the first declaration through day 364.
The residents chose different actions on 206 of 402 paired resident-days.

| Seed, resident | Sling error | Different choices | First different choice, day | First extra autumn sling, day | Trial start minus ordinary, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 3, Idris | 0.05757 | 61 of 134 | 100 | 285 | −137 to −2 |
| 3, Samira | 0.05721 | 63 of 134 | 95 | 287 | −137 to −2 |
| 11, Idris | 0.05885 | 82 of 134 | 95 | 285 | −30 to +552 |

The available actions and vetoes agreed on every pair. Only the offered skill
difficulty differed. Watch derives it from the resident’s current competence.
Every paired decision used zero temperature and no suggestion. We summed the terms of
each available action and matched the winning score and offer ID to the start.

In every first disagreement, the ordinary resident chose sling practice and
the trial resident chose craft. The gap below is the craft score minus the
sling score. Positive gaps favour craft.

| Seed, resident | Start shift, ms | Craft samples, ordinary / trial | Recorded craft hours, ordinary / trial | Ordinary gap | Trial gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| 3, Idris | −6 | 3 / 1 | 135 / 120 | −0.0047 | +0.0127 |
| 3, Samira | −2 | 2 / 1 | 120 / 105 | −0.0293 | +0.0104 |
| 11, Idris | 0 | 2 / 1 | 120 / 120 | −0.0298 | +0.0102 |

## What a practice declaration leaves out

Declaring practice can improve competence. Completing a chosen action also
teaches the resident what to expect next time. On seed 11, Idris had practised
craft for the same number of hours at the same decision time. The trial
had one fewer remembered craft outcome.

With these defaults, after `n` samples the expectation has confidence
`n / (n + 3)`. The score term `curiosity:unknown` scales the remaining
uncertainty `3 / (n + 3)` by a common multiplier for that decision.
Swapping only the craft sample count in this term reversed **all three
first disagreements** in both directions. Every other term stayed fixed.

We checked how far the result extends. Starting with day 90 counts, we added
each completed craft, sling or rest activity. All 3,708 checks against
remembered counts agreed. For each of 3,216 alternative scores, the other
live alternatives predicted an interval for the omitted uncertainty term.
All observed terms fell inside those intervals. We allowed half a 0.0001
score unit plus 0.000000002 for earlier rounding. Integer arithmetic confirmed
the results, including the cap on the uncertainty term.

When we swapped the counts of **all actions** in that term, only five pairs
exchanged both winners across the full rounding interval. On seed 3 they
were days 100 and 145 for Idris and 95 and 349 for Samira. Day 331 for Samira
was inconclusive. On seed 11 only day 95 reversed both winners for Idris.

This explains one contribution to recorded decisions. We did not simulate
a season with the alternative choices. The three residents were selected for
their skill errors, so these counts cannot estimate failure rates in other villages.

## Scope and checks

The private adapter used scenario 31 from Games commit
`80a7e2f6b6334461b34b1d2dcff264cf74cc28bd` and an HF 5 development build.
These observations do not describe scenario 32 or the release build of HF 5.

The trial considered year days 93 through 269, reserving every fifth day,
cards, transitions and their preceding days for ordinary play. It used
[Watch’s offers](../src/watch/sim/season.ts), nine hours of sleep, fifteen
hours of daytime activity and practice at the offered difficulty with quality
0.7. The last declaration was day 268. Seed 3 had 138 declarations and seed 11
had 137. A declaration supplied no decision or completed action.

On seed 11 both sides used the [two-decision consent rule](../src/watch/sim/proposal-evidence.test.ts).
The ordinary run also rolled back day 296 of play, year day 356, after a
crisis boundary refusal. The recovery record and retained outcomes on both
adjacent days confirm the missing completion. We excluded that day. A separate
sleep correction removed the recovery and still missed the skill tolerance.
The Human Framework repository’s `docs/time-passage.md` records the schedule,
thresholds, original marriage refusal and sleep control.

The HF source fingerprint was
`676be388bdfc3f9f7ab5ba0c1563b669a9657b1824f3e28dcfaa92667343eb73`.
The embedded build was
`6533009500d568dae3b15d91e0de5d43a63a00512fcff322c6b7acc6d1dc2068`.

A read-only observer recorded choices and receipts. Each of the four runs
reproduced its original dusk save and separate actor, world and queue record
byte for byte. The table gives SHA-256 for each file.

| Seed | Run | Save | Actor, world and queue record |
| ---: | --- | --- | --- |
| 3 | Ordinary | `5083dc080376ca707b23e2a4b2e97b03fea6f365d69b03a9c351e3db1c077c85` | `3f3fbb06198be0f4ff8c3c1fdf6df53db64cdf17662684bf710f523af856c0cf` |
| 3 | Declared routine | `f13c5907b369be0a630a04361f963512267a7b824535effdc80b3b5b62295f85` | `f4484f7dce833303b2146fb2767ff8244349933aa1ca3e7238f1187833dd8574` |
| 11 | Ordinary | `92671c4ab6b0d0b0a6f7baf78d9dcb07d19124ca8e6c4f17107c5fa9ec818655` | `214cede6459b061ce8fcce2eb615f07a45e5df27836366e046cbc3b77d963cda` |
| 11 | Declared routine | `9b61efb9ad438c7bc0bd7c9ab6783058e4d626d0e5588ff0caafc852f39c28b4` | `471eb97657bc59f5f3ff8e495a19c84b026b26640dff0686e26a5acf4bde1f0f` |
