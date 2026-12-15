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
