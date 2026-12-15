# Dilan round two measurements

All rows come from `scripts/measure-hf4.ts` on Node 26.12.0. The design is section 4 and step 1 of `briefs/halil-design.md` in the story-state checkout. These are simple policies, not people.

## Suggestions that landed in week one

Seeds 1000 to 1003. "First" taps the first option the other voice is not pushing.

| Edition and policy | Mon | Tue | Wed | Thu | Fri | Sat | Week |
|---|---:|---:|---:|---:|---:|---:|---:|
| 0.10.6, first | 2/32 | 8/28 | 6/26 | 2/32 | 8/20 | 4/4 | 30/142 (21%) |
| 0.11.0, first | 20/28 (71%) | 20/24 (83%) | 24/24 (100%) | 28/32 (88%) | 20/28 (71%) | 4/4 | 116/140 (83%) |
| 0.11.0, last | 16/28 | 16/24 | 20/24 | 30/32 | 24/28 | 4/4 | 110/140 (79%) |
| 0.11.0, hold all Monday, then tap | 20/28 | 20/24 | 23/24 | 28/32 | 21/28 | 4/4 | 116/140 (83%) |
| 0.11.0, tap when willing, otherwise hold | 28/28 | 24/24 | 24/24 | 32/32 | 20/24 | 4/4 | 132/136 (97%) |
| 0.11.0, random | 20/24 | 16/20 | 15/18 | 21/21 | 13/15 | 3/3 | 88/101 (87%) |

The first-option pass line is met: 55% or more on Monday, 65% or more on each later day, 90% or less over the week. The 0.11.0 numbers match the design's table, so no strength was changed.

The four seeds behave almost alike under a fixed policy. Treat them as one observation repeated, not as four independent weeks.

## Harness change

Neighbouring seeds gave the random policy almost the same first draw. The harness now mixes the seed before the first draw. This changes the random policy's choices only.

## Weeks kept in week one

Kept needs more than 55% of promises and at least two of the four people (Mum, Aylin, Ece, Murat).

| 0.11.0 policy | Runs | Promises kept | People | Weeks kept |
|---|---:|---|---|---:|
| First | 4 | 11/11 each | 4 each | 4 |
| Last | 4 | 7/11 each | 3 each | 4 |
| Silent | 4 | 2/11 each | 0 each | 0 |
| Always the other voice | 4 | 2/11 each | 0 each | 0 |
| Random, seeds 1000 to 1003 | 4 | 7, 4, 7 and 5 of 11 | 3, 1, 4 and 1 | 2 |
| Random, seeds 1004 to 1043 | 40 | | 0 to 4 | 3 |

Random kept 5 of 44 weeks (11%). The first four seeds alone gave 2 of 4, which is not "loses more than half", so 40 more were run before the number of people was fixed. Two of four people is kept.

In these runs the people test never changed a verdict: every week that passed on promises also had two people. It names the cost on Saturday, but it did not make the week harder for any policy measured.

These week-one rows were measured before the Saturday people rule was wired. The 40 later random runs used the shipped rule.

## Whispered words

A whisper adds 0.10 to the suggestion. Each whispered card was also answered with an ordinary tap, from the same state.

| 0.11.0 policy | Seeds | Whispers | Answers gained | Answers lost |
|---|---|---:|---:|---:|
| Whisper whenever possible | 1000 to 1003 | 48 | 0 | 0 |
| Random, with whispers | 3000 to 3003 | 31 | 1 | 0 |

A whisper almost never changes her answer, because the options that carry learned words are already willing. No whisper was measured while she was wary. The bonus stays at the design's 0.10.

## Weeks two and three

One run each, seed 1000. Each cell gives suggestions landed, promises kept and the verdict.

| Edition and policy | Week 1 | Week 2 | Week 3 |
|---|---|---|---|
| 0.10.7, first | 8/36; 6/11; slipped | 11/32; 11/17; kept | 12/22; 10/10; kept |
| 0.10.7, random | 9/24; 3/11; slipped | 17/22; 7/17; slipped | 8/12; 6/10; kept |
| 0.11.1, first, week-one strengths throughout | 30/35; 11/11; kept | 36/37 (97%); 17/17; kept | 22/22 (100%); 11/11; kept |
| 0.11.1, first, as shipped | 30/35; 11/11; kept | 29/37 (78%); 16/17; kept | 21/22 (95%); 11/11; kept |
| 0.11.1, silent, as shipped | 2/11; slipped | 6/17; slipped | 6/10; kept |
| 0.11.1, always the other voice, as shipped | 35/38; 2/11; slipped | 32/36; 5/17; slipped | 19/22; 2/10; slipped |
| 0.11.1, random, as shipped | 23/25; 7/11; kept | 16/22; 5/17; slipped | 9/11; 7/10; kept |

**Changed:** with week-one strengths, trust is so high by week two that she turns down almost nothing. A tap now has strength 0.7 in week two and 0.6 in week three, whatever her trust. At 0.8 nothing changed. Week one is untouched.

**People rule:** it applies to week one only. Its four tests name week-one moments. Weeks two and three keep the old rule, which looks at promises alone.

**Still weak:** week three stays at 95%, above the 90% ceiling set for week one. Week two's Tuesday is 4/7 (57%). A silent third week is kept at 6/10. The old edition's silent third week was not measured. One seed cannot show how much these vary.

## Older editions

The same mixed run of taps, holds and silence (seed 1000) was played on the branch's starting commit and on this one. The final states were identical: one full week of 0.10.0, 0.10.3, 0.10.4, 0.10.6, 0.10.7 and 0.10.8, and three full weeks of 0.10.7. The pinned hashes in `test/hf4-dispatch.test.ts` cover Monday only.

## Time to open a saved week

Opening a finished week took about 20 seconds in a development build on a busy machine. The save check replays the week several times before it opens. That check was not changed. From Tuesday on, the Resume button now says "Opening your week…" while it runs.
