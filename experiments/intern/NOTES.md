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

- `node experiments/intern/check.mjs` covers the lamp, teaching, costs, carry-forward, clock, handoffs and terminal state. Its 22 checks include eight deliberately broken versions. Each separate `--mutate=NAME` invocation must exit 1.

  | Mutation | Regression the check detects |
  | --- | --- |
  | `early-handoff` | An untrained helper takes over |
  | `flat-learning` | Precise and rough lessons take the same time |
  | `free-reuse` | Reuse consumes no recovered stock |
  | `inert-relay` | The next flight gets no benefit from a relay |
  | `lost-bend` | Reload moves the contact |
  | `unfrozen-ending` | The clock advances after the final arrival |
  | `missing-key` | A theme's Turkish table lacks a line |
  | `lost-placeholder` | A theme's Turkish line drops a `{placeholder}` |

- `node experiments/kit/check/phone.mjs intern` runs the game and hint in WebKit iPhone and Chromium Pixel emulation. Touch and keyboard inputs perform a bad fit, a correction, the solo, later bench work, all handoffs and all three deliveries. The test advances the browser clock between actions. It checks 320 × 568 controls in English and Turkish, reduced motion, a reload during a commission, a stale second tab and a final flight that lands while the cover is open.
- The phone check intercepts the lab endpoint. It checks the event fields (the kit records the usual input trace), all six prestige records, and a single finish after reopening the ledger. The kit adds its usual transport and session metadata. Production ingestion has not been exercised.
- `npm run check:lane` covers the repository lane. Intern is a static experiment. It has no game-package install, engine dependency or release manifest.

After the themes were added (2026-12-02), the local run passed all 22 simulation checks, all four game and hint checks across the two browser engines, and all 260 repository tests. Each named mutation exited 1 on its own targeted assertion.

## What changed in review

The first solo drawing used the last hand demonstration's gauge, which belongs to the other contact. The illustration now follows the apprentice's own contact and lights during her test. The active order names the worker who has the job. The ending uses Mina's lifetime count and lists each flight. Save writes are serialized across tabs so reopening a stale cover cannot roll back a completed order. On short phones, the offer screen puts the illustration beside the heading to keep all three decisions within reach.

Astra 6.2 built the simulation and the save coordination. Terra 6.1 drew the illustrations and drafted the two language tables. Sol 6.2 built the bots and acceptance checks. The coordinator built the interface, integrated the kit and verified the browser runs.

## Themes

The owner said the game need not use a repair theme. The idea underneath stays: an idle game that ends, one small hands-on task first, each prestige trains someone to do your job fully and moves you up a layer, and the hands-on layer stays open. A theme is now a skin over the same rules. `sim.js`, its numbers, the seven layers, the checks and the bots are shared. A theme changes the words in both languages, the illustrations, the page colours and how the hands-on task looks.

| Theme | First task | Gauge and its two variants | Layers | Recovered item, ending |
| --- | --- | --- | --- | --- |
| Lamp (`lamp`, default, unchanged) | Bend a battery contact and test the lamp | Contact gauge: leaf contact, coil contact | Bench, Workshop, Business, Company, Conglomerate, World, Planets | Recovered contacts. A light at every settlement |
| Kitchen (`kitchen`) | Lift the lid, season a flat pot to the mark, taste it | Pinches of seasoning: lentil soup, bean stew | Stove, Kitchen, Café, Restaurants, Food company, World, Planets | Jars of stock. A warm meal at every settlement |
| Garden (`garden`) | Dig a hole, set the planting depth, plant and water | Planting depth: radish seed, bean seed | Garden, Allotment, Market garden, Co-op, Seed network, Reforesting, Terraforming | Saved seeds. Each world turns green as its seeds arrive |

A lemonade stall that grows into trade routes was the third candidate. It was left out because it overlaps the kitchen (season to taste, sell food) and its hands-on task is weaker than planting depth. The cast (Mina, Jo, Inez, Ravi, Ada, Nico) is shared, so the Turkish suffixes in handoff lines stay correct. Each theme has its own world names for the third planet.

The picker sits under Play on the cover until a run exists. Options has a Theme row at any time. The choice is a kit setting (`intern:set:theme`). The run save also records the theme it was last played in; it fills in the setting only when the setting is missing. The lab start info carries `theme` from `options.snapshot()`, one of `lamp`, `kitchen`, `garden`, and a change is the usual `setting` event. No kit file changed.

Code: `themes.js` holds the theme list, the shared words and each theme's English and Turkish tables and units. `words.js` asks the theme table first, then the shared one. `art.js` has a palette per theme and look, and per theme the title, bench, workshop and business pictures, a settlement icon for the company, network and planet scenes, and its own ending emblem. The network and world scenes reuse one layout with the theme's icon and colours. Dead keys that no screen used (resource labels, `soloOffer`, `help` and similar) were dropped from the lamp table. The lamp strings that remain are unchanged.

### Theme checks

- `check.mjs` now has 22 checks. Two are new: every theme's English and Turkish tables have exactly the lamp table's keys with the same `{placeholders}`, plus units for every resource; and for every theme and language, a scripted run to the finish can say every line the game shows with that run's numbers, and every scene draws in both looks without a missing value. Two new mutations each exit 1: `missing-key` (a Kitchen Turkish line removed) and `lost-placeholder` (a Garden Turkish placeholder dropped).
- `phone.mjs` now expects `theme` in the lab start keys and allows `theme` setting events. It picks Garden on the cover, checks the cover story and 320-pixel layout, and switches to Kitchen and back in Options during an order, checking the heading and the save. It passed in WebKit and Chromium locally with `PLAYWRIGHT=/path/to/a/playwright/install`.
- A scratch script (not in the repository) played each theme from the cover to the ending in Chromium at 390 × 844, in English and in Turkish, with no page errors and no unfilled placeholder on the ending screen. The Blueprint look of Kitchen and Garden was looked at in a still render of the title, bench, market and planets: readable, though the Garden Blueprint keeps a sun in a night sky.

Not verified: native Turkish reading of the new lines, how the new pictures read on a real phone, sound, and whether either new theme is more fun than the lamp. The ledger line for planets says "1 relays" or "1 seed stations" in all themes; that plural was already in the lamp ledger and was left as it was.

### Open taste call

**Which theme should be the default for a new player?** Lamp is the default because it is what ships today. Pick each theme on the cover and play to the first solo. If Kitchen or Garden is the default, change `def` in the `theme` setting in `main.js` and the default check in `check.mjs`. The lab now records which theme each run used, so the share of players who switch away from the default can settle it later.

## Owner playtest

**Print or Blueprint as the default?** Switch Illustration in Options after Mina's solo, then look again on the first flight. Print is the current default. Both looks are playable.

**One relay or a direct launch first?** Both routes ship. The question for a player is whether the earlier first arrival makes the direct route worth considering. The numerical trade-off is measured. Its appeal, the amount of waiting, human first-play time, real-phone touch and sound, and native Turkish phrasing still need a person.
