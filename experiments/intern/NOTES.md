# Intern to CEO play notes

A first run starts at the kitchen table. Move the battery contact to the marked position and test the lamp. Mina watches both contact shapes before she offers to take the bench. A successful solo repair opens the workshop. Six handoffs later, the third planetary delivery closes the ledger. Its flight log gives the time each crossing actually took.

## What a player can change

| Decision | Measured consequence at standard pace |
| --- | --- |
| Teach a precise fit or an adjacent working fit | Mina needs 12 or 18 seconds respectively on that contact. The gauge stays where the player put it after a failed test. |
| Reuse or buy in the workshop | Reuse takes one recovered contact and earns five cash on delivery. Buying costs four cash up front and earns six on delivery. The supplier provides two new parts. |
| Return to the bench during an order | A precise hand repair removes up to eight seconds from the current job. A working fit removes up to four. During an actual flight a hand repair stocks the shelf for a later launch. |
| Stay in a role or hand it over | Another order increases that role's capacity. Handing over fixes its management choices and lets its worker contribute to later orders. In the standard run the six delegates helped on 18, 15, 12, 9, 6 and 3 subsequent orders. |
| Prepare a relay or dispatch immediately | On the same starting network, preparing the first relay delayed the first arrival and shortened the three crossings together from 238 to 212 seconds. The second flight took 61 seconds with the relay and 78 without it. |

Three apprentice lamps save three seconds of fitting if both lessons were rough, or five seconds if both were precise. The shelf stops at six lamps. Each order can take up to three. It debits the listed inputs immediately and credits its outputs on arrival. Crew and supply contributions use the shared diminishing-returns formula in `kit/econ.js`. The seed selects which contact the player sees first. Gauges, deadlines, costs and flight times are deterministic. There is no penalty for coming back late.

## Scripted play

Run `node experiments/intern/bots.mjs` for a 30-minute comparison. The sensible player can make one bench input every two seconds and checks for new management work every five seconds. Its reported time includes waiting for the real simulation deadlines. The bot does no extra bench work after promotion.

| Policy | Outcome |
| --- | --- |
| Idle | Stayed at the bench with zero completed repairs. |
| Tap the primary repair button repeatedly | Opened the lamp. Testing it without bending the contact earned zero repairs. |
| Repair by hand and decline every handoff | Finished 225 lamps in 30 minutes and stayed at the bench. The longer acceptance run finished 450 in an hour. |
| Teach both shapes, alternate orders, build one relay, then dispatch directly | Finished in 1,259 seconds with 31 inputs, two hand repairs and 58 apprentice repairs. The longest interval between inputs was 80 seconds. Seeds 1, 2 and 7 reached the same finishing time. |

## Checks

- `node experiments/intern/check.mjs` covers the lamp, teaching, costs, carry-forward, clock, handoffs and terminal state. Its 18 checks include six deliberately broken versions. Each separate `--mutate=NAME` invocation must exit 1.

  | Mutation | Regression the check detects |
  | --- | --- |
  | `early-handoff` | An untrained helper takes over |
  | `flat-learning` | Precise and rough lessons take the same time |
  | `free-reuse` | Reuse consumes no recovered stock |
  | `inert-relay` | The next flight gets no benefit from a relay |
  | `lost-bend` | Reload moves the contact |
  | `unfrozen-ending` | The clock advances after the final arrival |

- `node experiments/kit/check/phone.mjs intern` runs the game and hint in WebKit iPhone and Chromium Pixel emulation. Touch and keyboard inputs perform a bad fit, a correction, the solo, later bench work, all handoffs and all three deliveries. The test advances the browser clock between actions. It checks 320 × 568 controls in English and Turkish, reduced motion, a reload during a commission, a stale second tab and a final flight that lands while the cover is open.
- The phone check intercepts the lab endpoint. It checks the event fields (the kit records the usual input trace), all six prestige records, and a single finish after reopening the ledger. The kit adds its usual transport and session metadata. Production ingestion has not been exercised.
- `npm run check:lane` covers the repository lane. Intern is a static experiment. It has no game-package install, engine dependency or release manifest.

The final local run passed all 18 simulation checks, all four game and hint checks across the two browser engines, and all 247 repository tests. Each named mutation exited 1 on its own targeted assertion.

## What changed in review

The first solo drawing used the last hand demonstration's gauge, which belongs to the other contact. The illustration now follows the apprentice's own contact and lights during her test. The active order names the worker who has the job. The ending uses Mina's lifetime count and lists each flight. Save writes are serialized across tabs so reopening a stale cover cannot roll back a completed order. On short phones, the offer screen puts the illustration beside the heading to keep all three decisions within reach.

Astra 6.2 built the simulation and the save coordination. Terra 6.1 drew the illustrations and drafted the two language tables. Sol 6.2 built the bots and acceptance checks. The coordinator built the interface, integrated the kit and verified the browser runs.

## Owner playtest

**Print or Blueprint as the default?** Switch Illustration in Options after Mina's solo, then look again on the first flight. Print is the current default. Both looks are playable.

**One relay or a direct launch first?** Both routes ship. The question for a player is whether the earlier first arrival makes the direct route worth considering. The numerical trade-off is measured. Its appeal, the amount of waiting, human first-play time, real-phone touch and sound, and native Turkish phrasing still need a person.
