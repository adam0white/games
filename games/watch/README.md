# The Night Watch

Guide the watch in a walled village through many winters. The people grow older and raise new generations.

From the monorepo root, run `pnpm --filter watch dev` and open `http://localhost:5173/watch/`.
Run `pnpm --filter watch check` for lint, type checking and the imported tests.

The game keeps chronicles in IndexedDB `night-watch` version 1. The current snapshot uses state version 5 and scenario 26. The in-game export and the native `scripts/play-watch.ts` harness read the same scenario.
