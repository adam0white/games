# The Night Watch

Guide the watch in a walled village through many winters. The people grow older and raise new generations.

From the monorepo root, run `pnpm --filter watch dev` and open `http://localhost:5173/watch/`.
Run `pnpm --filter watch check` for lint, type checking and the imported tests.

The game keeps chronicles in IndexedDB `night-watch` version 1. The current snapshot uses state version 5 and scenario 28; pages of scenarios 26 and 27 still open and keep their own rules. The in-game export and the native `scripts/play-watch.ts` harness read the same scenario.

## Waits

Three stretches pass without the player: the day between two watches, the weeks from the last night to the thaw, and the rebuilding of a saved page.

- While a dawn page is read, the worker lives the coming day on a branch of the run (`WatchRun.branch`). The dawn page stays the run and the saved page until the player goes on and the day is over, so the tab can be closed at any time. Anything that changes the dawn (a talk, a visit) drops the branch and begins again.
- Once the player goes on, the page shows the day or the weeks as they are computed (`sim/passing.ts`). It shows only what people did.
- A saved page is rebuilt once from its seed and input log and must equal the saved state in full (`PageOpening`). The title page begins this after its first picture, and the Continue button joins it.
- Scenario 28 opens its first winter on day 60, so 24 unplayed days follow the six nights, not 84. Later winters are whole.
- Scenario 28 lives a day nobody watches in two choices a person, and reads the wall every five minutes while no raider is near. Scenarios 26 and 27 keep their rules.
