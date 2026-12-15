# Hillfall: notes

A quick 3D ant war at `/hillfall/`. Built 2026-12-15 as the proof run of `docs/big-leap.md`: one session, the lead
model wrote every file. Keep this page under about 150 lines: add a line, remove a line.

**No person has played it.** Balance numbers are bots against bots. Sound has not been heard by a person. It has
not been run on a real phone.

## Files

| File | What it is |
| --- | --- |
| `sim.js` | The rules. Pure and repeatable: 20 ticks a second, one seeded stream, orders only through `sim.cmd()` |
| `maps.js` | Five seeded, point-symmetric maps on a 2-unit grid: 0 open, 1 rock, 2 water |
| `ai.js` | The rival: four styles (rusher, hoarder, skyward, warden) at three levels. It uses the same orders a player does and sees the whole map |
| `bots.mjs` | AI against AI: `node experiments/hillfall/bots.mjs 60 [map] [--mut=feast,storm] [--v]` |
| `models.js` | Every creature and prop as geometry made in code |
| `render.js` | The three.js view (r187 from `../kitchen/vendor/`): instanced ants, fog of war, effects, camera, button portraits |
| `audio.js` | Cues and a three-layer score that follows the fighting, all Web Audio |
| `main.js`, `index.html` | Menus, input, HUD, the coach, saving, recording |
| `scripts/hillfall.test.mjs` | Rule tests in the repo lane |

## Rules in one paragraph

Workers gather from piles on their own. Food hatches ants at the hill. Standing on a stump with no enemy near takes
it: more food, more room, and a thorn that shoots after 20 s. Evolving (200 food) unlocks beetles and wasps.
Soldiers run down spitters, spitters shoot wasps, wasps sting beetles and workers, beetles crush soldiers and hills.
Hills shoot two targets at once, so a hill falls to beetles or to numbers. Fruit drops near the middle every 75 s.
At 9:00 the side with fewer stumps loses hill health until it falls. Last Stand has no rival hill, only raids.

## Measured (2026-12-15, `bots.mjs 60`, normal against normal)

All 60 finish. Median 6.8 minutes, shortest 3.1, longest 11.2; 22 end after nightfall. Wins: rusher 14/24,
hoarder 9/22, skyward 16/24, warden 7/22. Seats 25:35. Before hills shot two targets the rusher won 20 of 24 and
the median was 5.4 minutes.

## Choices made without the owner

- All ground orders are attack-moves; "Fall back" is the only plain move. Simpler on a phone; costs fine control.
- No building placement. Stumps are the only expansion.
- The rival sees through fog. Its edge on Hard is 15% more food and faster decisions.
- English only. The lab norm is English and Turkish through `kit/i18n.js`; not done.
- Listed under `EXPERIMENTS`, not on the main page. Moving it up touches the ordered lists in AGENTS.md.
- three.js is imported from Sky Kitchen's folder. It should move to the kit when a third game needs it.

## Tried and dropped

- Hill health 3000 with one shot a second: rushes ended games in about three minutes.

## Open

- A person's first ten minutes. Then the next leap takes its brief from what that person says.
- Real-phone frame rate. The "Fast" picture setting turns shadows off and lowers the pixel ratio.
- A page check in the phone suite.

## Second pass (2026-12-15)

A second model took the first build with one brief: play it, say what is weakest, make it a lot more fun. Its notes are in `ASTRA.md`. It added Honey Run (now the default mode; the first build's rules remain as Siege), rebuilt the insects and the garden (`garden.js`, `spectacle.js`), and reworked the one-thumb controls. It could not open a browser in its sandbox.

Checked afterwards in Chromium at iPhone 13 and 1280x720 sizes: both a Honey Run win and a loss reach the result card, 61 frames a second, no console errors. `bots.mjs 20`: all finish, seats 10:10, median 1.5 minutes. 14 rule tests pass.

Open: a Honey Run round is about 90 seconds between bots. Whether that is too short is for a person to say after playing. Harvest is the weakest opening (see `ASTRA.md`).
