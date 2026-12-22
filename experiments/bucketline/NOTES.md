# Bucket Line · first build · 2026-12-22

Unlisted at /bucketline/. Adam's test is whether a villager's refusal makes
him change his next few orders and want another attempt. No person has played it.

## Node first

Run `node experiments/bucketline/check.mjs` with Node 26.12.0. Seeds 1–100
per village, no earned gear. The same starting state goes to each policy.
The first run to pass all gates preceded the scene. The final two columns
show how the second pass and the final bot changed the result.

| Village | First legal | Fire only before / final | Careful before scene | Careful final |
| --- | ---: | ---: | ---: | ---: |
| Willow Spring | 0 | 44 / 50 | 100 | 100 |
| High Ridge | 0 | 14 / 15 | 100 | 100 |
| Salt Flats | 0 | 4 / 5 | 96 | 100 |
| Red Kiln | 0 | 3 / 0 | 92 | 99 |
| Storm Cape | 0 | 4 / 3 | 90 | 97 |

Each figure is wins in 100. First legal lost every time in both runs.
The planners compare the same one-turn fire outcomes, water, wind, next
embers and stamina. Fire only predicts assent from everyone. The real
shift still uses HF. Careful uses the actual offers and values winning
trust, releasing an owner from home duty and resting at the pump.
The middle three must each meet 70% losses, 70% wins and a 20-point gap.
All 91 fixed orders on each board lost (45,500 trials). A collapsed target
forces rest thereafter. The test replays 1,535 finished runs from JSON,
including four loadouts and January 2027's 31 UTC dailies.

All 500 openings changed a post at Play. Of 3,000 opening answers, HF
refused 1,215 (665 norm:home, 550 norm:risk) and deferred 196 for
need:safety. The first changed answer speaks immediately. Seed 1 starts
with Ali offering his barrel. Fatigue (norm:spent) comes later.
The test changes conviction and voice trust independently and checks
that HF changes the action. It also checks the spare at a dry well,
expiry, wind, row edges, soaking and loss. Bot results say nothing about fun.

## Rules and provenance

- `people.js` presents a post and alternatives to HF 4.17.0. The HF
  decision must match its start request. No substitute verdict exists.
  Each consultation uses a fresh run, memoized by the complete situation.
  The game carries energy, trust, home damage and promises across shifts.
  HF supplies the choice and reason. The game writes the dialogue.
- Rebuild the shipped ESM with `node experiments/bucketline/hf/build-hf.mjs`
  after the frozen workspace install. The adapter follows Otterbend.
  The build follows Hold Still and retains the HF and fdlibm notices.
- Orders resolve on Send or Rest. Nothing advances while reading.
  The brigade spends water before fire spreads. Each remaining roof
  above zero gains one heat. At six before growth it sends two downwind.
  Eleven destroys it. Lose two houses or leave fire after turn 14 and lose.
  The final embers land on turn 10. Settings has the complete player rules.
- The villages add turning wind, slower replenishment, extra kiln embers
  and reverse spread on even turns. Opening heat uses kit grade and toward.
  A campaign win unlocks the next village. The first three unlock a
  larger cistern, gloves and longer soaking. Equip one in Settings.
- The same UTC date always uses the same board and plain buckets.
  Score is 1,000 for winning, 200 per standing house, 15 per unused
  turn, 5 per trust and 3 per water, minus accumulated burning heat.
  Retry keeps the seed. A new campaign game uses the next seed.
- `bucketline:brigade` holds preferences, unlocks, local best scores,
  one current run and the last finished replay. A new game replaces
  the current run. Version 1 stores setup and orders. Keep this generator
  and the HF decisions for old replays and days when changing rules.
- Kit room tables require a Worker change and deployment outside scope
  (workers/lab-ai/src/table.mjs, TABLE.games). No linked mode.
  Lab recording needs the updated lab Worker deployed. No deployment here.

## Second pass and limits

The lead wrote the game, gates, models, sound and registration. GPT-6.2
Astra's isolated second pass found five quiet turns after a good opening.
Kept its double ember strike on turn 8 and its two-turn spare bucket
after a counteroffer. The lead added trust previews and reason-aware
planning. The six homes keep one layout. Lines repeat. Willow Spring
can still ease off early. Morning and dusk are selectable, morning first.

No browser opened. Inspected a phone-aspect CPU projection of the meshes.
Exercised controls in Node with the workspace DOM simulator and checked
the animated path with the renderer stubbed. No live lab, WebGL, phone,
audio or native Turkish verification. Run `node experiments/kit/check/phone.mjs bucketline`
when browsers are available. Both /bucketline/?auto=1 and the same URL
with &lang=tr should reach body[data-auto=won] through button clicks.
Auto skips sound, game saves and recording. Inspect the opening refusal,
double-strike labels, tap regions and handoffs at 360 × 660.
