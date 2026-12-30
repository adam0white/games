# Testing choices in Exile 2.3

A useful test can disprove a specific promise about play. Can a traveller see danger in time to act? Can a reader use a clue before choosing? Can they change someone’s mind? Use the same starting state, change one input, then measure what a player can do next. Keep the counterexample.

These are scripted comparisons. They can expose a lost choice, an illegible warning or a reward with no effect. They cannot establish that someone will enjoy the game. Play the scenes without the answers before reading the spoilers below.

[What happened eight years after two travellers built a granary](granary.md) shows why counting survivors alone can hide a decline at the workshops.

## The price of a favour

A new traveller rides from camp to Nell on The road, seed 37. [The replay](offers.mjs) uses normal movement and the command log. They arrive with one yarrow. The job asks for two. Spending 13 crowns at the same counter leaves just two crowns, two yarrow and a signed job the traveller cannot finish that day with those goods.

Instead, leave the job unsigned. Gather nearby and return with three yarrow on tick 650. Each row starts with those same three plants and 15 crowns. XP and crowns are **changes**. The last column shows what Nell hands over on the same request for barley after saving and replaying. Asking is a separate action.

| Choice | Yarrow given up | Crowns | XP | Barley on asking |
| --- | ---: | ---: | ---: | ---: |
| Keep everything | 0 | 0 | 0 | 0 |
| Sell two | 2 | 14 | 2 | 0 |
| Fill today’s order | 2 | 20 | 11 | 0 |
| Take the job and deliver | 2 | 17 | 13 | 2 |
| Give one | 1 | 0 | 4 | 2 |
| Fill the order, then give one | 3 | 20 | 15 | 2 |
| Ask for 22 immediately | 0 | 0 | 0 | 0 |
| Give one, ask for 22 and deliver | 3 | 22 | 17 | 2 |
| Sell one and ask for 22 | 1 | 7 | 2 | 0 |
| Sell one and fill the order, either way round | 3 | 27 | 13 | 0 |

Selling one and donating one each bring the mill to nine yarrow. Both times the mill can pay 22. Only the gift earns Nell’s favour here. The traveller who wants money can take 27 instead. The best choice depends on what the traveller needs. This is one seed and day. Stock, prior treatment and bargaining skill can change the answer. The replay checks each transfer against both inventories and both purses.

## A clue at the ferry

[Read the paired choices and the negative control](reading.md). The reader saw only the scene and a goal. Another check played both paths through the host. Substituting a different lead behind an unchanged choice label must cost the traveller the shortcut. Reverse the order of the options and try a scene where the other choice wins before attributing the result to the writing.

## A sow on the path

[The charge comparison](charge.mjs) places the traveller on the animal’s route. Six seeds, two initial distances, five defences and 37 input delays give 2,220 timing trials. Each test runs for 42 ticks. Record the first injury and whether the requested action actually started. The sweep runs the movement and animal rules in isolation. At both distances on two seeds, 72 controls and boundary cases also run from restored households through the full simulation. The two paths must agree.

A straight walk through the charging sow avoided injury in all 12 starting positions in the earlier build. After the collision change it failed in all 12. Idle and backwards-facing guard also failed. The successful windows for the five defences stayed the same. Values below are the last successful input delays after the warning, in seconds at 20 Hz.

| Initial distance | Step left or right | Back away | Guard facing the sow | Roll sideways |
| --- | ---: | ---: | ---: | ---: |
| 2.94 m | 1.50 | 1.20–1.25 | 1.60 | 1.60 |
| 1.20 m | 1.25 | 0.75–0.85 | 1.35 | 1.35 |

The design target reserves 400 ms for the round trip and scheduling and 600 ms for a response. At close range backing away alone misses that target. Sidestepping works on both sides. The player can still act a little after the charge begins because the animal has to cover the remaining ground. Those timing allowances are assumptions. No human reaction times or internet latencies were measured here.

[Two seats in a browser](charge-view.mjs) checks a different failure. Only the threatened traveller should see the instruction. It should clear when they move aside. The test also checks the size and position of the nearby button. It uses the real projections and simulation with local, synthetic transport.

## Run the checks

Use the pinned Node version and the installed workspace from the games root. Run the tests in sequence. For a first pass, add `--smoke` to the charge command for one seed.

```sh
node docs/research/exile-2.3/offers.mjs
node docs/research/exile-2.3/witness.mjs
node docs/research/exile-2.3/case.mjs
node lab/scripts/suite-lock.ts -- node docs/research/exile-2.3/charge.mjs
```

For the browser check install the [local browser dependencies](../../../workers/exile/README.md). Serve `experiments` on loopback as in the [game setup](../../../experiments/exile/README.md#run-and-inspect). Pass that origin to the check.

```sh
node docs/research/exile-2.3/charge-view.mjs chromium http://127.0.0.1:8000 three
node docs/research/exile-2.3/charge-view.mjs webkit http://127.0.0.1:8000 atlas
node docs/research/exile-2.3/charge-view.mjs chromium http://127.0.0.1:8000 atlas off
```

## How to extend the comparison

- [Second Nature](https://github.com/threepointone/second-nature) suggests ways to make actions read clearly. Test the timing of the action separately from its cue. Vary the frame rate and interrupt the action. A perfectly visible warning can arrive too late.
- [Jaffe and colleagues](https://grail.cs.washington.edu/wp-content/uploads/2015/08/jaffe2012ecg.pdf) compare play with and without a capability. Remove one option at a time. Keep money, time, harm and relationships separate so a single score cannot erase a viable way to play.
- [Felt](https://mkremins.github.io/publications/Felt_SimpleStorySifter.pdf) finds connected events in simulation histories. Use the event sequence to locate a possible story. Replay without its first event before claiming the later outcome depended on it.
- [Earlier Exile comparisons](../exile-2.2/README.md) test the household over multiple days. Carry a promise across a save, a missed deadline and a change of holder. Check who can act and who bears the cost in each branch.
