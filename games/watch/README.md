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
- Beside each running or closed page the worker keeps a view of it: what the page shows, as JSON (`pageFrame`), in the IndexedDB database `night-watch-views` (`view-cache.ts`). When a saved page is asked for, its view is shown at once to read while the page is rebuilt. It is used only if it matches the saved text's SHA-256, the framework version, the worker's hashed address and its own checksum. Nothing can be done on it, and a page whose clock runs then waits for "Play on" (the worker itself holds the clock, because controls sent during a load are dropped). If the rebuilt page shows something else, the rebuilt page wins and the player is told. Deleting this database loses nothing.
- Only the view is kept, because the people cannot be. The framework gives back a live run from a saved copy only by living it again (`restoreRun`), so play cannot begin before the rebuild is over.
- Scenario 28 opens its first winter on day 60, so 24 unplayed days follow the six nights, not 84. Later winters are whole.
- Scenario 28 lives a day nobody watches in two choices a person, and reads the wall every five minutes while no raider is near. Scenarios 26 and 27 keep their rules.
