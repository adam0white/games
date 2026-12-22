# Dilan’s other voice in 0.16.0

The pencil can insist after Dilan has chosen against it on six consecutive cards this week. In week one it can do this only while she trusts it at least as much as you. Taking its suggestion or starting another week resets the count. Only completed choices on shown cards count. A choice made while you stay quiet counts too. The pencil never insists in a borrowed voice.

Six is the only new tuning constant. The pencil can now challenge a long run of successful suggestions in week three, even without the week-two bonus. HF still decides what she does. We keep tap strength, pull strength, trust and the two daily holds unchanged.

## What we tried

I ran the Reads willingness policy on seed 1000 to compare three changes. Each row shows the pencil’s wins in direct disagreements.

| Rule | Week 1 | Week 2 | Week 3 |
|---|---:|---:|---:|
| 0.15.0 | 1/29 | 2/22 | 0/22 |
| Raise the multiplier from 0.75 to 1 | 3/29 | 6/20 | 0/22 |
| Set it to 1, 0.75 and 1 by week | 3/29 | 5/20 | 0/22 |
| Let the pencil insist after six choices | 3/29 | 4/23 | 3/22 |

Both multiplier changes left week three flat. The policy used ten holds that week, up from two. The global increase also cost Dilan the second week. Changing week one affected later trust and choices even when week two kept its old multiplier.

I first tried six choices without the trust limit. On seed 17, the pencil overruled the shelf on Thursday. Friday lost its follow-up and four weekdays had the same number of cards. On seed 1000 after a Monday of holds, it also took Saturday’s only card. The first-week trust limit protects both choices. See `test/week-shape.test.ts` and `test/round2-dilan.test.ts`.

## All seven policies

The [0.15.0 measurements](other-voice-measure-2026-12-18.md) and the 0.16.0 runs use the same local cast and seeds 1000–1019. Losses count only direct disagreements with the pencil. They exclude borrowed speech. Silence has no disagreements. Slipped weeks count seeds out of 20.

| Policy | Week | Opposed losses in 0.15 | In 0.16 | Slipped in 0.15 | In 0.16 |
|---|---:|---:|---:|---:|---:|
| First option | 1 | 12.5% | 9.8% | 0 | 0 |
| First option | 2 | 37.4% | 28.0% | 0 | 0 |
| First option | 3 | 30.0% | 22.3% | 0 | 0 |
| Against the pencil | 1 | 11.9% | 19.0% | 0 | 0 |
| Against the pencil | 2 | 20.6% | 28.2% | 0 | 0 |
| Against the pencil | 3 | 1.6% | 13.6% | 0 | 0 |
| Random | 1 | 19.4% | 19.4% | 16 | 16 |
| Random | 2 | 44.4% | 44.4% | 10 | 10 |
| Random | 3 | 21.2% | 21.2% | 4 | 4 |
| Always quiet | 1 | — | — | 20 | 20 |
| Always quiet | 2 | — | — | 20 | 20 |
| Always quiet | 3 | — | — | 5 | 5 |
| Naive newcomer | 1 | 26.0% | 26.0% | 14 | 14 |
| Naive newcomer | 2 | 65.4% | 65.4% | 14 | 14 |
| Naive newcomer | 3 | 37.5% | 37.5% | 1 | 1 |
| Least willing | 1 | 33.0% | 33.0% | 5 | 5 |
| Least willing | 2 | 56.1% | 56.1% | 7 | 7 |
| Least willing | 3 | 33.0% | 33.5% | 0 | 0 |
| Reads willingness | 1 | 1.2% | 10.3% | 0 | 0 |
| Reads willingness | 2 | 11.7% | 17.4% | 0 | 0 |
| Reads willingness | 3 | 0.0% | 13.6% | 0 | 0 |

Reads willingness kept all three weeks on every seed. The pencil won 60/580, 80/460 and 60/440 disagreements. Random and Naive newcomer kept the same number of weeks as before. Their loss rates matched to one decimal place. First option lost less often in all three weeks.

The careful policy had the same loss counts on every seed in 0.16.0. These runs test one way to follow the labels. They cannot tell us how often a person will follow them.

## Willingness

The forecast and the actual choice both use `pullFor` in `src/sim/game-hf4.ts`. Both pass the pencil’s insistence to HF. The label still reports whether HF predicts assent or compliance for the gesture. Reads willingness landed all 520, 380 and 380 suggestions flagged willing. Its losses came when it tried an opposing tap anyway. No label threshold or wording changed.

## What the player sees

The card says “The other voice insists.” If Dilan follows it, the journal records both events. The choice alone cannot establish why she made it. The live journal remembers the forecast in memory. After a restore it uses the facts before that card and, for a qualifying first-week streak, replays to the card to check trust. The save has no new field. Seed 1000 in `test/round1c-app-integration.test.ts` checks the card, guide, result and restored record against 0.15.0.

The 0.16 story gives Aylin the hand left in the cropped photo. On the last Saturday Dilan asks to do the photos with Mum if she spent Tuesday on the shelf. If they sorted the photos together, she asks for a copy with all three of them in it. See `test/week-three.test.ts`. Keep the old simulation words behind the edition check. The Saturday hashes in `test/edition.test.ts` and `test/edition-render.test.ts` include those words.

Run `node scripts/measure/transcript.ts 0.16.0` for the two Dilan readings, Halil’s month and the October calls in `.transcripts/v16/`. With no argument the script writes the continuing edition to `.transcripts/`.

## Reproduce

Run these commands from `games/murmur` with Node 26.12.0. Use a separate output directory for each edition.

```sh
mkdir -p scratch/016
node scripts/measure/dilan-sample.ts --edition 0.16.0 scratch/016
node scripts/measure/dilan-summary.ts scratch/016 scratch/016
```

For the multiplier trials use `--edition 0.15.0 --seeds 1` with `--variant pull-full` or `--variant pull-weekly`. Put `thoughtful` after the directory. The JSON counts include `willing` and `willingLost` for the two policies that read the labels.
