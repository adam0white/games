# Archive

Code that is no longer built, deployed or checked. Nothing under `archive/` is served. Git history is intact, so anything here can be moved back.

| Path | What it is | Archived | Why |
| --- | --- | --- | --- |
| `archive/prototypes/copper-afternoon/` | Bake-off prototype: a repair workshop afternoon with visitors and colleagues who decide for themselves. `sim.js` is the rules, `people.js` the cast, `main.js` the view, `bots.mjs` and `client-smoke.mjs` the checks. Design: `docs/design/copper-afternoon.md`. Play notes: its `NOTES.md`. | 2026-11-23 | Owner: it "has some value, but let it go for now; we'll reuse it for something else later". |
| `archive/prototypes/long-road/` | Bake-off prototype: a wagon trail with a small party. | 2026-11-23 | Owner: "The long road can go." |
| `archive/games/commonstead/` | HF game: eight residents finish a storehouse before a storm. | 2026-11-23 | A new game failed to start in the iPhone browser profile (Playwright WebKit: "Saved game changed in another tab"); it had no owner verdict. |
| `archive/games/island/` | Not a game: a viewer for recorded runs of an HF person and a language model on one island. The same viewer is served by the HF site at `/lab/island/`. | 2026-11-23 | Never on the public list; a duplicate of the HF site copy. |
| `archive/games/hearsay/` | HF game: Hatice runs a tea garden in Istanbul and tries to open a paid workers' lunch on Day 13; what people hear changes who comes. | 2026-11-23 | Same street, cast and subject as The Stairwell; no owner verdict. Triage proposed merging it into The Stairwell. |
| `archive/games/goodhands/` | HF game: Nermin runs a placement agency in Izmir and matches workers to households. | 2026-11-23 | The largest game to maintain (about 60,000 source lines, 143,000 test lines) and it opens on tabs and notes. Owner sees potential in it. |
| `archive/games/valley/` | HF game: one six-hour harvest morning of a larger stewardship design. | 2026-11-23 | One morning of a larger design; the heading prints over the map on a phone. |
| `archive/games/child/` | HF game: Zehra chooses whose work her daughter watches across five ages. | 2026-11-23 | Reads as a worksheet: the same three choices repeat each afternoon. No owner verdict. |
| `archive/games/days/` | HF game: a short Ink story, three days of leave after a father's death, in a PixiJS room. | 2026-11-23 | Shares its story engine with His Word; choice text is hard to read over the picture. |
| `archive/games/smoke/` | HF game: Smoke on the Stairs. You are the caretaker of an Istanbul apartment building on fire; a three-minute round to talk four neighbours down to the street before the stair closes or your breath runs out. | 2026-11-23 | Outside tester t1 answered "Drop" (tester note 104, 2026-11-23); no further reason given. The note may be a mis-tap: see below. |
| `archive/lab/lantern-fp/` | Lab page: Lantern from the bow in WebGL2. | 2026-11-24 | First person is a view in Lantern now. |
| `archive/lab/lantern-echo/` | Lab page: Lantern in the dark, steered by rings of sound. | 2026-11-24 | Owner rejected it in the lab cleanup. |
| `archive/lab/lantern-voice/` | Lab page: steer Lantern by humming (`pitch.js` is YIN pitch detection, reusable). | 2026-11-24 | Owner rejected it. |
| `archive/lab/lantern-spark/` | Lab page: Lantern with no lantern; a spark from a tin lights the river for a moment. | 2026-11-24 | Spark is a mode inside Lantern now (`experiments/lantern/modes/`, `/lantern/?mode=spark`). |
| `archive/lab/lantern-rhythm/` | Lab page: Lantern as a rhythm game; rocks on the beat drum, each ember plays the next note of the tune. | 2026-11-24 | Owner kept the ember melody; it is in Lantern's music now (`experiments/kit/music.js`). The beat-grid river was not folded. |
| `archive/lab/lantern-tide/` | Lab page: Lantern with readable currents; fast water saves the flame, the lee behind a rock relights it. | 2026-11-24 | Tide is a mode inside Lantern now, rebuilt as five stages (`experiments/lantern/modes/`, `/lantern/?mode=tide`). |
| `archive/lab/lantern-duet/` | Lab page: two boats, one thumb each, joined by a rope of light that takes embers and snags on rocks. | 2026-11-24 | Duet is a mode inside Lantern now, its rules unchanged (`experiments/lantern/modes/`, `/lantern/?mode=duet`). |
| `archive/lab/lantern-race/` | Lab page: up to eight boats race the same river live, by room code; bots when alone or offline. | 2026-11-24 | Race is a mode inside Lantern now, its rules and room unchanged (`experiments/lantern/modes/`, `/lantern/?mode=race`). |
| `archive/lab/ant-creatures/` | Lab page: Living Animals, every Ant Promotion animal on a rig with legs, spine and tail, and a zoo to poke them. | 2026-11-24 | The rig and drawing are Ant Promotion's fifth look, Living (`?look=4`). The zoo was not carried over. |
| `archive/lab/ant-hide/` | Lab page: Ant Hide, rocks that block sight and tall grass that hides you, in a copy of the Ant Promotion sim. | 2026-11-24 | Folded into Ant Promotion as sparse cover from level 4 (`ant-promotion/cover.js`), "but less prevalent". The lab's dense meadow, search sweep, grass slow-down, eye icon and tip were not carried over. |
| `archive/lab/ant-evolve/` | Lab page: The Meadow Evolves, a gene pool of animal traits bred within a session against the player, with a mercy rule. | 2026-11-24 | Folded into Ant Promotion as a meadow that learns from how one player plays, run after run (`ant-promotion/meadow.js`, field guide on the menu). The in-session breeding, the gene pool and the mercy rule were not carried over. |
| `archive/lab/ant-nemesis/` | Lab page: the first version of the named rival. | 2026-11-24 | The rival is in Ant Promotion. `workers/lab-ai` still writes its lines. |
| `archive/lab/ant-wilds/` | Lab page: animals hunt animals. | 2026-11-24 | It is Ant Promotion's Wild rules now. |
| `archive/lab/ant-swarm/` | Lab page: a pheromone simulation; the player paints scent for hundreds of ants. | 2026-11-24 | Owner rejected it. |
| `archive/lab/ant-draft/` | Lab page: eight waves, defend the queen, pick a card after each wave (build A). | 2026-11-24 | Owner rejected it. |
| `archive/lab/ant-draft-b/` | Lab page: the same brief by a second builder (build B). | 2026-11-24 | Owner rejected it. |
| `archive/lab/ant-quests/` | Lab page: four meadow residents give tasks; lines can come from `/lab-api/quest`. | 2026-11-24 | Owner rejected it. The endpoint was removed from lab-ai on 2026-12-02; restored, the page gets a 404 there and keeps its built-in lines. |
| `archive/lab/ant-nest/` | Lab page: draw where ants dig in a nest cross-section; rain floods it. | 2026-11-24 | Retired by the lab: parked since the tester did not notice the idea under test. |
| `archive/lab/night-flock/` | Lab page: the first sheepdog page. | 2026-11-24 | Retired by the lab: Night Flock (`experiments/flock/`) is its deeper rebuild. |
| `archive/lab/boat-b/` | Lab page: a second build of Paper Boat, six streets. | 2026-11-24 | Owner rejected it. |
| `archive/lab/pisti/` | Lab page: the Turkish card game Pişti against a bot, with a daily deal and friend play by link (`workers/lab-ai` still accepts `pisti` tables). | 2026-11-24 | Owner rejected it after playing. |
| `archive/lab/hub-a/` | Lab page: draft home A for the small games, two shelves (on your own, with a friend). `hub.js` and `hub.css` are shared by all three drafts. | 2026-11-24 | Owner picked C with B's deck; the home is `experiments/small/` (catalogue, previews and marks moved there). |
| `archive/lab/hub-b/` | Lab page: draft home B, a swipe deck with a pick of the day and Surprise me. | 2026-11-24 | Its deck is the lower half of `experiments/small/`. |
| `archive/lab/hub-c/` | Lab page: draft home C, three tonight with a result card and a streak. | 2026-11-24 | It is the top of `experiments/small/`; its `hub:*` keys are read there. |
| `archive/lab/night-lamp-keeper/` | Lab page: draw a route from lamp to lamp so neighbours walk home lit. | 2026-11-24 | Owner rejected it after playing. |
| `archive/lab/night-kite/` | Lab page: a kite as a rigid body on a string in a seeded wind field. | 2026-11-24 | Owner rejected it after playing. |
| `archive/lab/night-loaves/` | Lab page: dough as a soft body: knead, rise, bake, hand out. | 2026-11-24 | Owner rejected it after playing. |
| `archive/lab/lantern-ripples/` | Lab page: Lantern on simulated water, a height field the wake, pickups, rain and hits set rippling. | 2026-11-24 | Owner accepted it "but improve it and only into 3d version": the improved water is in Lantern's 3D views (`experiments/lantern/ripples.js`, `ripples-gl.js`). |
| `archive/lab/cinderhill-battle/` | Trial page: two colonies meet head-on across open ash, a two-cell gap and a one-cell tunnel mouth. | 2026-11-28 | Owner: "Fold other work on cinder hill into this". Its frontage rule is filed for the game (beads, under `lab-5w7`). |
| `archive/lab/cinderhill-tournament/` | Trial page: a border settled by display in a ring, ninety seconds of paced waves. | 2026-11-28 | Same. Its rule is filed for the game. |
| `archive/lab/flame-a/` | Trial page: Pass the Flame A, a relay flame carried one leg down a river toward the horizon and passed on by link (`#f=...`). | 2026-11-29 | Owner: "it'll be confusing if we present both as separate". Merged with B into Lantern's Pass the Flame mode (`experiments/lantern/modes/flame*.js`), which keeps its rules as pace Brisk, its drawing as view Horizon, and reads its links. |
| `archive/lab/flame-b/` | Trial page: Pass the Flame B, the same relay seen from above, with the lights of every earlier carrier (`?flame=...`). | 2026-11-29 | Same. The mode keeps its drawing as view From above, its cadence as pace Calm, and reads its links. |
| `archive/experiments/nightshift/` | Experiment: Tiptoe Museum. Freeze runaway exhibits with a torch until they return to their plinths. | 2026-11-29 | Owner: "Tiptoe museum is too elementary". |
| `archive/experiments/boat/` | Experiment: Paper Boat. You never steer the boat; you move the water. | 2026-11-29 | Owner: "too elementary". |
| `archive/experiments/breath/` | Experiment: Hold Your Breath. Run a smoky building floor by floor, breathing only where the air is clean. | 2026-11-29 | Owner: "too basic". |
| `archive/experiments/matchmaker/` | Experiment: Good Match. Match each helper on the street to the home that needs them. | 2026-11-29 | Owner: "I don't understand Good match". |
| `archive/experiments/intern/` | Intern to CEO. The original main game and its hub previews. | 2026-12-13 | The Fox replaces the game. The owner said "let this fully replace the intern to CEO". Old links go to `/fox/`. |
| `archive/experiments/intern-lamp/` | Lamplight. Keep a city lit through a storm. | 2026-12-13 | The owner chose The Fox over this trial. The owner said "let this fully replace the intern to CEO". Old links go to `/fox/`. |
| `archive/experiments/intern-water/` | Water Charter. Manage a hillside water network. | 2026-12-13 | The owner chose The Fox over this trial. The owner said "let this fully replace the intern to CEO". Old links go to `/fox/`. |
| `archive/experiments/intern-shadow/` | Shadow puppetry. Teach a flight and direct a show. | 2026-12-13 | The owner chose The Fox over this trial. The owner said "let this fully replace the intern to CEO". Old links go to `/fox/`. |
| `archive/experiments/fox-moon/` | The Fox Ate the Moon. First job trial. | 2026-12-13 | The full game includes the opening. The owner said "let this fully replace the intern to CEO". Old links go to `/fox/`. |
| `archive/experiments/fox-late/` | The Fox Ate the Moon. Last three jobs trial. | 2026-12-13 | The full game includes the later jobs. The owner said "let this fully replace the intern to CEO". Old links go to `/fox/`. |
| `archive/experiments/hillfall/` | Hillfall. A quick 3D ant war, the first big-leap build (`docs/big-leap.md`). Its notes are `NOTES.md` and `ASTRA.md`; `hillfall.test.mjs` and `bots.mjs` still run from the repository root. | 2026-12-15 | Owner, after playing: "a bit fun. I would like to not publish this, but fold good elements from this into 1-2 existing games of ours." Old links go to `/cinderhill/`. |
| `archive/games/smallworks/` | Small Works, a repair workshop. [Export a save](https://pocketpicnic.party/saves/smallworks/). | 2026-12-15 | Owner approved in `lab-e4th` and advanced the date on 2026-12-15. |
| `archive/games/neighbours/` | Neighbours, reopening a flooded community hall. [Export a save](https://pocketpicnic.party/saves/neighbours/). | 2026-12-15 | Owner approved in `lab-e4th` and advanced the date on 2026-12-15. |
| `archive/games/lefthand/` | The Left Hand, carrying aid through a snowy village. [Export a save](https://pocketpicnic.party/saves/lefthand/). | 2026-12-15 | Owner approved closure on 2026-12-15. |
| `archive/games/warren/` | The Warren, digging a village refuge. [Export a save](https://pocketpicnic.party/saves/warren/). | 2026-12-15 | Owner approved closure on 2026-12-15. |
| `archive/games/word/` | His Word, resolving a tailor's conflicting promises. [Export a save](https://pocketpicnic.party/saves/word/). | 2026-12-15 | Owner approved closure on 2026-12-15. |
| `archive/experiments/holdstill/` | Hold Still, a family portrait experiment. | 2026-12-22 | The owner enjoyed it but saw no standalone game. The Night Watch took its faces and kept portraits (games PR 1107). Old links go to `/watch/`. |
| `archive/experiments/fixit/` | Fix-It Stall, a repair stall with 44 levels, a daily stall and races by link. | 2026-12-26 | Owner, 2026-12-23: "Delete fix it stall". Players keep their `fixit-save` and its badge credit. Old links go to `/small/`. |
| `archive/experiments/otterbend/` | Otterbend, a riverside zoo run with keepers who can refuse orders. | 2026-12-22 | The owner found it too basic (see `docs/big-leap.md`). Old links go to `/`. |

## Restore an experiment

1. Move the archived directory from `archive/lab/`, `archive/experiments/` or `archive/prototypes/` to `experiments/<slug>/`. Keep `/lab/` retired. Check relative imports and asset links after the move. The hub-b and hub-c drafts import shared files from hub-a.
2. List `/<slug>/` exactly once in the [experiment catalogue](../experiments/experiments/catalog.js) or the [small games catalogue](../experiments/small/catalog.js). Add or restore the entry in `experiments/kit/games.json`. Add or restore a phone check for the new path, or give the reason for skipping it in `NONE` in `experiments/kit/check/phone.mjs`. Check that the selector resolves with `node experiments/kit/check/phone.mjs <slug> --list`. If the experiment records play, check its slug in `LAB_PROTOTYPES` in Human Framework.
3. Remove a `pageMoved` entry for the restored slug in `worker-settings.mjs` so `/<slug>/` serves the page. If the page had a `/lab/<slug>/` address, set its `labMoved` entry to `/<slug>/`. Update those redirect expectations in `scripts/redirects.test.mjs` and match the resulting Worker-first paths in the rollback `wrangler.jsonc`.
4. Run `node --test scripts/experiments.test.mjs scripts/lab-catalog.test.mjs scripts/redirects.test.mjs scripts/worker-first.test.mjs scripts/deploy-preflight.test.mjs` from the repository root. Verify the restored page and its old links.

## Archive or restore a registered game

To archive a game, move `games/<slug>/` to `archive/games/<slug>/` and remove its `games.json` entry. If it has a legacy Worker route, remove it from `legacyRoutes` in `worker-settings.mjs` and from `wrangler.jsonc`. Retire any separate zone redirect for the game. Add a route through `archivedHosts` only if its old host still serves a redirect, as the Small Works host does for the game and its historical editions. Update the root lockfile with `pnpm install --lockfile-only` and set `listed: false` in the HF site's `apps/site/src/games.ts` if listed there. Keep the original GitHub repository and the original deployment pending an owner decision.

To restore a game, move it back to `games/<slug>/` and recover its registry entry from before the archive. Use the current exact dependency pins and update the workspace lockfile. Keep any old-host redirect disabled until the game passes the [redirect gate](../docs/migration.md#redirect-gate). Follow the [development guide](../docs/development.md) for game checks, the full build and release verification.

## Old hostnames

The old archived hosts were deleted on 2026-11-25. See [Old game subdomains](../docs/infrastructure.md#old-game-subdomains-deleted-2026-11-25).

If a retired host needs this Worker to redirect every path, restore its DNS if it was deleted. Set `assets.runWorkerFirst` to `true` in `worker-settings.mjs` and `assets.run_worker_first` to `true` in `wrangler.jsonc`. Add the hostname to `archivedHosts` and its `<host>/*` route to `wrangler.jsonc`. The primary configuration derives its route from `archivedHosts`. Update the Worker-first tests for the new policy and run the redirect and redirect-preflight tests. Verify that requests matching existing asset paths reach the Worker and return a 302 to the games shelf. Asset matching ignores the hostname, so under asset-first routing a matching asset can bypass the redirect.

## Ideas worth reusing

Owner, 2026-11-23: archived games "have some good ideas that should stay open to reuse/revive in a future game". Each item names what the code does and where it is. None of the six newly archived games imports from outside its own directory.

### Hearsay

- **News changes as it is repeated.** `route()` in `archive/games/hearsay/archive/hf3/src/sim/game.ts` records every retelling with its root, parent, origin and steps. A speaker with low honesty can move a claim one step along a ladder of worse traits, at most two steps, by a seeded hash. This is only in the older HF3 code under `archive/hf3/`; the current `src/` has no bend. Design: "How rumours travel" in `archive/games/hearsay/docs/design.md`.
- **Opposite-trait testimony.** `archive/games/hearsay/archive/hf3/src/sim/testimony.ts` turns a claim ("honest") into its opposite with the truth flipped, and lets a more trusted contradicting source discredit earlier testimony.
- **Claim, disprove, correct.** `contradict()` and `confrontHatice()` in the same `game.ts` cut trust and queue a confrontation. The current edition's `answerConfrontation()` in `archive/games/hearsay/src/sim/garden4-stakes.ts` lets the player own the error (an apology) or stand by it (the garden closes for a day).
- **Trust-gated booking.** `wantsLunch()` and `reserveLunch()` in `archive/games/hearsay/src/sim/garden4-stakes.ts` accept a reservation only if the person trusts the player and holds no strong doubt about three named others.

### Good Hands

- **Says, heard and seen cards with crossed-out doubt.** `addNote()` and `synthesize()` in `archive/games/goodhands/src/sim/index.ts` weight each note by its source, derive a yes, maybe or no reading, and cross out older notes that disagree. Types: `Note` and `Source` in `archive/games/goodhands/src/sim/types.ts`. `readingBasis()` in `archive/games/goodhands/src/ui/render.ts` says in words why a reading stands. Rationale: "Show, don't count" in `archive/games/goodhands/docs/design.md`.
- **Interview answers and reference calls that can mislead.** `answerFromReadings()` in `archive/games/goodhands/src/sim/voices.ts` makes a low-honesty candidate claim the ideal and a quiet one undersell. `referenceReply()` in `archive/games/goodhands/src/sim/references.ts` bends a former employer's account by bias and honesty.
- **Two-sided placement negotiation.** `archive/games/goodhands/src/sim/negotiation.ts`: wage, hours, day off, trial days and fee; each side accepts, counters or refuses with a spoken reply; the placement is confirmed only when both accept.
- **Outcomes and review.** `trialResults()` and `placementDay()` in `archive/games/goodhands/src/sim/index.ts` and `archive/games/goodhands/src/sim/arrangements.ts` test whether agreed terms hold; the `Review` type in `types.ts` shows each person's truth beside the player's notes.

The owner's own reason for seeing potential is not recorded in the game's files; the only source is `docs/triage-2026-11-23.md`.

### The Valley

- **Paid help request.** `archive/games/valley/src/sim/terms.ts` (`TERMS`, `applyTerms`, `recordHelpWork`): the player sets grain aside for an hour-based offer; the person agrees or declines; delivery follows later; stopping early still pays what was earned.
- **Replies that carry the person's own reason.** `archive/games/valley/src/sim/hf.ts`, `archive/games/valley/src/sim/dialogue.ts` and the rules in `archive/games/valley/docs/design.md`: no generic line where it would be wrong, and the steward's read of a person is an approximate hunch that a visit refreshes.
- **Gifts held in escrow.** `giftEscrow` in `archive/games/valley/src/sim/brokering.ts` holds a bridal gift; an unused gift returns to the granary while provisions and time stay spent. Meals consume grain in `archive/games/valley/src/sim/steward.ts`.
- **The larger design.** `archive/games/valley/docs/design.md` describes seasons, years, the elders' gathering in the third winter and losing by missing the due twice. `archive/games/valley/src/sim/game.ts` still has the year-end and gathering code, which the morning episode does not run.

### What the Child Saw

- **Choosing whose work the child watches.** `preparationChoices` in `archive/games/child/src/choices.ts` builds one choice per available teacher, each with a stated cost to the household, plus a no-lesson option.
- **Learning from what was watched.** `archive/games/child/src/model.ts` (`resolve`) and `archive/games/child/src/hf.ts` (`heldMethods`, `conditionalMethodEvidence`): the method watched most often and most recently decides what she does in a crisis.
- **Host facts across time skips.** `hostState`, `nextChapter` and `chapterMonthAt` in `archive/games/child/src/model.ts` and `publish` in `archive/games/child/src/hf.ts` carry food, well, water reserve and recorded deaths across jumps from age 3 to 18.
- **A crisis the player observes but does not choose.** `decide` in `archive/games/child/src/hf.ts` returns the child's choice, and the game narrates it with its cost.

### Three Days

- **Ink runner with a clock that choices spend.** `choose()`, `spend()` and `choiceCost` in `archive/games/days/src/engine.ts` check each clicked choice against its Ink `action:` tag, apply a host consequence and spend free hours; an unaffordable choice is refused with a note. Story source: `archive/games/days/src/story.ink` (compiled `src/story.json`; `pnpm story` recompiles).
- **PixiJS room that is optional.** `mountRoom(element)` in `archive/games/days/src/room.ts` returns `update(view)` and `destroy()`, avoids the unsafe-eval path, hides the canvas from assistive tech and honors reduced motion; the DOM controls work without it.
- **Continuity bridge.** `archive/games/days/src/continuity.ts` (with `archive/games/days/test/carryover.test.ts`) runs a shared cast through the shelf with recorded opening inputs and claim receipts, so replay never reads the shelf.

The triage says Three Days shares its Ink engine with His Word; that was not checked against His Word's code.

### Smoke on the Stairs

Why dropped: the outside tester (id t1) answered "Drop" to "keep it or drop it?" on 2026-11-23 (tester note 104) and gave no further reason. Caution: note 104 arrived 68 ms before note 105, an answer the tester withdrew as a mis-tap (note 106), so 104 may also be a mis-tap. The archive follows the owner's instruction to archive; if the tester says otherwise, revive it.

- **Smoke that comes in waves on a clock.** `stepWorld()` in `archive/games/smoke/src/sim.ts` runs a 360-tick period (18 s at 20 ticks per second) per night: 220 ticks thin (density about 0.08), 140 thick (about 0.76), phase offset by seed. Density per floor rises slowly with time and starts on the seed's origin floor, reaching other floors 100 ticks per floor later. The screen counts down to the next wave, so the player can time a crossing. Thick smoke slows the caretaker to 45 per cent (`playerSpeed()`).
- **Round deadline and breath, two ways to lose.** The stair closes at tick `3000 + seed % 201` (150 to 160 s) and the caretaker's breath fills with smoke density while on a smoke floor and recovers in thin smoke or outside (`g.breath`). A lost round still reports partial outcomes: who reached the street, who died inside, who firefighters brought out to hospital.
- **Per-person smoke tolerance, no dice in play.** `smokeTolerance` is 850 to 1200 density-ticks, fixed from the seed and person; exposure accumulates each tick on the resident's floor and death is the threshold crossing. Early evacuation is safe, waiting through several waves is not, and the replay stays deterministic.
- **Neighbours who can refuse, with trust that pushing spends.** `speak()` sends each request to the HF person as an offer (`follow`, `books`, `route`) with a strength, and `come` ("insist") is used after earlier answers. A refused or protested follow shows the person's reason, and a person pushed into thick smoke stops and says so (`stopsInSmoke()`) until asked again in thin smoke. "Walk with me" is the gentler invitation. Needs HF 4.17.0; the offer mapping is in `archive/games/smoke/src/hf4.ts`.
- **Seeded roster per night.** `createGame()` picks who is away, who is asleep (needs a word before they listen) and who is holding back, from the seed, so each night has a different set of people to rescue from one cast of four.
- **Companion help without orders.** Burak checks the stair and returns to help Sevim tie her books without being asked (`status: 'helping'`, tasks of 80 ticks each); a neighbour who cannot see the stair follows only after the torch shows it (`routeKnown`). The torch costs walking speed (1.65 against 2.1).
- **Walk cue and a screen-only test policy.** A walk-cue line states where you are, where the tap sends you and the time to arrive; followers walk out when you reach the street. `archive/games/smoke/src/cold-policy.ts` is a player policy that sees only the rendered text and enabled buttons, a useful check that the screen alone carries the state.

The bake-off ended on 2026-11-23 with Lantern and Ant Promotion as the two games that get the work.
