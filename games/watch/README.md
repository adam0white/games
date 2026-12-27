# The Night Watch

Guide the watch in a walled village through many winters. The people grow older and raise new generations.

From the monorepo root, run `pnpm --filter watch dev` and open `http://localhost:5173/watch/`.
Run `pnpm --filter watch check` for lint, type checking and the imported tests.

The game keeps chronicles in IndexedDB `night-watch-pages` version 1. The current snapshot uses state version 5 and scenario 32. The in-game export and the native `scripts/play-watch.ts` harness read the same scenario. Earlier pages stay on this device. Use their original build to open them. This edition shows a notice and offers a new village.

## Waits

Three stretches pass without the player: the day between two nights, the weeks from the last night to the thaw, and the open seasons from the thaw to the next winter.

- While a dawn page is read, the worker lives the coming day on a branch of the run (`WatchRun.branch`). The dawn page stays the run and the saved page until the player goes on and the day is over, so the tab can be closed at any time. Anything that changes the dawn (a talk, a visit) drops the branch and begins again.
- Once the player goes on, the page shows the day or the weeks as they are computed (`sim/passing.ts`). It shows only what people did. The weeks are saved every five seconds.
- The open seasons are 275 real days. Each takes one to a few seconds and holds the worker while it runs, so the night's three speeds would change nothing and are not shown. The page counts the days and measures the time left from the days just seen (`ui/season-wait.ts`). "Pause the days" answers at once on the page; the worker stops after the day it is in. The page is saved about every eight seconds.
- Measured in a browser on a Mac mini that was busy with other work (load 7 to 12), from the button at the thaw to the first dusk: 4 minutes 10 seconds for a village of ten, 6 minutes 15 seconds for one of thirteen. A phone has not been measured. With the browser killed in the open seasons, four times of four, the village came back 3 to 7 days earlier than it stood and went on. The page offered it 1.3 seconds after it was opened.
- A saved page holds the whole state, so opening one lives nothing again.
