# Runbook: changing the list of small games

Use this whenever a game joins the small games page (`/small/`), leaves it, is renamed or changes address.
Owner, 2026-12-02: "Do a run book to make sure we do all the updates and edits whenever making a change to the list of small games."
That request followed Two Advisors joining with no hook, no picture, no progress reader and no README link.

`scripts/small-catalog.test.mjs` checks most of this list. A step marked **(test)** fails `npm run check:lane` when it is missed.
The steps marked **(by hand)** are not tested.

## Words used here

- **slug**: the game's id. It is the folder name, the lab recording name and the key in `hub:` saves. It never changes, even on a rename.
- **href**: the address the card links to. `/small/<slug>/` for games in `experiments/small/<slug>/`, `/<slug>/` for top-level games in `experiments/<slug>/`.
- **kind**: `quick`, `think` or `calm`. It picks the tile color and the slot in tonight's three.
- **time key**: the lab-record field and minutes that say how long a run takes: `['minLevel', 2]`, `['minRound', 8]`, `['minMatch', 4]` or `['minDay', 6]`.

## Adding a game

Every file and field, in order.

| # | File | What to add | Checked by |
|---|------|-------------|------------|
| 1 | `experiments/small/catalog.js` | One `g(slug, href, name, line, time, kind, extra)` line at the **end** of `SMALL` (never between existing games), and its join day in `JOINED` (step 10). `name` and `line` have `en` and `tr`. `extra`: `tr: true` when the game itself has Turkish; `players:` `'solo'`, `'same-phone'`, `'friend-link'` or `'online'`, or a list of them (anything but solo also puts the game under Play together); `of: <number>` when the game has a fixed number of levels. A game without `of` needs a one-line comment on why. | test (`small-catalog.test.mjs`, `stable-picks.test.mjs`) |
| 2 | `experiments/experiments/catalog.js` | Remove the game from `EXPERIMENTS` (or `TRIALS`) when it graduates. A folder on two lists fails. | test (`lab-catalog.test.mjs` and `small-catalog.test.mjs`) |
| 3 | `experiments/small/words.js` | `'hook:<slug>'` in both `en` and `tr`: a short line, 5 to 44 characters, that shows on the card under the preview. | test |
| 4 | `experiments/small/arrivals.js` (or `art.js`) | A still in `ART`: a 160x120 SVG string whose first element is `<rect width="160" height="120" fill="#hex"/>`, the ground color. | test |
| 5 | same file | A live preview in `LIVE`: `slug(){ return (g, t) => { ... } }`, a loop of about 5 to 6 seconds drawn with `draw.js` helpers. It must draw without throwing for t from 0 to 12 s. Look at it on a phone; the test does not judge it. | test (draws), by hand (looks) |
| 6 | `experiments/small/marks.js` | A reader in `P`: `<slug>(){ ... return { score, of?, finished?, today? } }`, from the game's own saves. Read the save keys from the game's code. The score only grows with play. | test |
| 7 | `scripts/small-catalog.test.mjs` | A save fixture under `finished` (games with `of`) or `played` (games without), using the game's real keys. The test also checks that each key appears in the game's folder. A game with no counted progress goes in `UNCOUNTED`; a game the page cannot read at all goes in `NO_PROGRESS` with a reason. | test |
| 8 | `README.md` | A link `[Name](https://play.adamwhite.work<href>)` under "Small games", in its kind's line, and the count in "holds N short games". | test |
| 9 | `experiments/kit/games.json` | Top-level games only: an entry for the slug. | test |
| 10 | `experiments/small/catalog.js` `JOINED`, `scripts/stable-picks.test.mjs` | The join day: the first whole UTC day after the game ships (the day after the merge, in UTC). Today's pick and tonight's three draw only from games joined by that day, and each game is ranked by its own seed, so the new game changes no earlier day and, from its join day, either wins a pick or stop or changes nothing (when it takes the pick, the old pick may take its own kind's stop). Add the slug to the end of `KNOWN_SMALL` in the test. Do not move the check day in `pages.mjs`: it is fixed at 2026-11-24. | test |
| 11 | `experiments/small/NOTES.md` | A dated section: who asked, what moved, the kind and time with whether each is measured or assumed, and what is not verified. Update the count in the Files table. | by hand |
| 12 | The game's own `NOTES.md` | Say it is a small game now, with the date. | by hand |

Only if it applies:

- **The game has a daily.** `experiments/today/dailies.js` and `today/words.js`, `experiments/kit/daycard.js`; then `scripts/daycard.test.mjs` and the `today` phone check.
- **The game should be in the share picture.** `experiments/all/share.mjs` has a fixed pick of twelve; change it on purpose only.
- **The game needs its own phone check.** Add a run in `experiments/kit/check/pages.mjs`; `phone.mjs <name>` runs it.
- The game calls `home(...)` from `experiments/kit/home.js`. It takes the slug from the address, so the back link to `/small/` needs nothing more. Check that it does call it.

## Removing a game

1. Move its line from `SMALL` to `LEFT` in the same file, with the first UTC day it is no longer drawn (step 6). Days before that keep it.
   For a move to the main page, keep its hook, still and preview while a day before `left` can draw it, skip step 2, and add the game to the end of `MAIN`.
2. Remove its hook (both languages), still, live preview and `P` reader, and its fixture and any `UNCOUNTED` or `NO_PROGRESS` entry in the test. The test fails on a live preview for a slug in neither `SMALL` nor `LEFT`.
3. Remove its README link and lower the count.
4. If it returns to stand-alone testing, add it to `EXPERIMENTS` in `experiments/experiments/catalog.js`. If it is archived, move it under `archive/` and list it in `archive/README.md` (see `AGENTS.md`).
5. If its address stops serving, add a redirect (next section).
6. Plan for the days it was drawn (AGENTS.md, "Consistency for players"). From the day it goes, the days it would have won go to the next-ranked game; no other day changes. Remove it at the start of a UTC day on which it is neither the pick nor one of tonight's three (`node --input-type=module -e "globalThis.localStorage={getItem:()=>null};const m=await import('./experiments/small/marks.js');for(const d of ['YYYY-MM-DD'])console.log(d,m.pickFor(d).slug,m.threeFor(d).map(g=>g.slug))"`), and take it out of `KNOWN_SMALL` in `stable-picks.test.mjs`. A game's `kind` changing counts as leaving one kind and joining another. Write a dated NOTES section.

Old `hub:` saves for the slug stay in players' browsers and do no harm.

## Renaming a game

Change only `name` and `line` in `catalog.js` (both languages), the hook if it names the game, the README link text, and the game's own title. Keep the slug, folder, saves and lab recording name. Picks depend on the slugs and join days, not the names, so a rename changes no day.

## Moving a game's address

The slug stays; only `href` changes.

1. Move the folder and change `href`.
2. Redirect the old address: `labMoved` (old `/lab/<name>/` addresses) or `pageMoved` in `worker-settings.mjs` for a top-level page. `scripts/redirects.test.mjs` and `worker-first.test.mjs` check them.
3. Update the README link, `experiments/kit/games.json` (top-level only) and any links in other games.
4. Saves keyed by the game's own address need a migration in the game; `hub:` saves are keyed by slug and need nothing.

## Adding content to a game's daily

A game's daily draws only from the content it had on that day (AGENTS.md, "Consistency for players"; `experiments/kit/daily.js`). To add a target, shape, plate, idea, job or the like that the daily draws from:

1. Append it at the **end** of the list. Never insert, reorder or remove inside the part the daily counts.
2. Add a step `['YYYY-MM-DD', newLength]` to the list's steps (`IDEA_STEPS`, `TARGET_STEPS`, `SHAPE_STEPS`, `POOL_STEPS`, `PLATE_STEPS`, `DAILY_JOBS`, …; the game's NOTES names them). Date it at least two days after the change ships; for Sling and anything the lab-ai bots replay, also after the lab-ai deploy. Without a step the new entry is never drawn by the daily, and the test says so.
3. A change to how the daily is made (a level, a generator, a rule) keeps the old behaviour for days before a dated switch (`*_FROM`), as Pour's `TARGETS_FROM` does.
4. `node --test scripts/stable-picks.test.mjs` checks both: no day before the step changes, and the days players saw keep their values.


From the repo root. `PLAYWRIGHT` names a folder where Playwright is installed (see the top of `phone.mjs`); run one browser at a time on a loaded machine.

```sh
node --test scripts/small-catalog.test.mjs
npm run check:lane
PLAYWRIGHT=<folder with playwright> timeout 600 node experiments/kit/check/phone.mjs small webkit
PLAYWRIGHT=<folder with playwright> timeout 600 node experiments/kit/check/phone.mjs small chromium
PLAYWRIGHT=<folder with playwright> timeout 600 node experiments/kit/check/phone.mjs experiments,all,today webkit
```

Then look at `/small/` at 390x844: the new card shows its name, hook and a moving preview, and its tile has a picture.

## Live check after deploy

Deploy runs after green CI on `main` (see `docs/development.md`). Then:

1. Open `https://play.adamwhite.work/small/` on a phone. Find the card: name, hook, preview moving, tile picture.
2. Play one round, return to `/small/`, and check the card shows Played, a count or Finished.
3. Open `https://play.adamwhite.work/` and check the small games card.
4. Fetch the live `small/catalog.js` and confirm it holds the slug: `curl -s https://play.adamwhite.work/small/catalog.js | grep -c "'<slug>'"`.
