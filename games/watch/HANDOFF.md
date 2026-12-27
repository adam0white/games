# The Night Watch handoff

## Scenario 32 · 2026-12-27

The keeper’s answer to a lesson and the decisions at a birth or gate now use the attending person’s HF
evidence. An answered lesson can earn or lose trust. An unanswered request earns no evidence. Keep the single-edition boundary.
Scenario 31 files and dawn pages receive the earlier-version notice. Leave their databases intact and
exclude their pages from pruning. See `src/watch/sim/keeper-evidence.test.ts`,
`src/watch/sim/night-input-replay.test.ts` and `src/watch/saves.test.ts` (lab-d96y).

A shared household needs two decisions. Save the proposal and answer under the same ordered pair
until the marriage is recorded. Reject a missing answer or a decision from somebody else. HF 4.17.0
uses a single API reference after the game verifies both. The newer API receives each person’s own
evidence. See `src/watch/sim/proposal-evidence.test.ts`.

Keep ordinary days in Watch. A [scenario 31 trial](docs/time-passage-2026-12-27.md) missed the
sling competence target for three residents. At their first different choice, each had fewer recorded
craft outcomes in the trial. This private HF 5 experiment leaves scenario 32 unchanged.

The dawn used by the album control has no proposal. Its rules still hash to `b2c24a1c`. Removing
the unused empty `acceptedProposal` field changed the full hash to `af59c3cf`. Restoring just that
field on a second copy reproduces the previous `f4060044` value. The test pins both. The file chooser
control spies on the two storage areas directly. In Happy DOM a read before installing a prototype
spy can leave the already bound method invisible to the spy.

Two tabs that resume the same page start with the same write stamp. The first writer commits the new
stamp and page together. The other tab keeps its run for download and must reopen to resume saving.
A stale tab cannot use a fallback save to replace the newer page. The grouped write uses gzip bytes
because a rejected Blob left private WebKit unable to finish a retry. Local two-tab tests in Chromium
and WebKit admitted one of two stale-cursor writes. `src/watch/worker-save-load.test.ts` covers a native
download opened as a file. File sessions keep Fallen separate from starting a native village.

The game came from `apps/site/src/watch/` in `adam0white/human-framework`. Its imported source commit is `e233e9ead9dcc085be148877d69d6fd250be41d8`. The original page is `https://human.adamwhite.work/watch/`.

Live verification and the central story shelf update are pending. The menu's checked release record still refers to the original release. Chronicles belong to the origin that saved them. Keep the original page available for returning players and file exports.

The play host sends browser visits through the site's move page to Pocket Picnic. The pinned Lab client supports character continuity and automatic release stamps on the play host. Verify those features on Pocket Picnic with an updated shared Lab release before switching the story shelf.

This paragraph records the migration. Opening a page now lives it once instead of twice; see "Waits" in the README. The cold-restore test reached its 30-second timeout in the builder sandbox on both the original and migrated source. Full qualification, the real-browser smoke and clean bundle assembly need the coordinator run.

## Village album, 2026-12-22

Open `/watch/?album=1&lang=tr` or `?album=1&lang=en` for the opening families. Close the album and select Kian at dusk to see his pictures with Ada. To see a saved village, continue its chronicle and open Menu → Village album. Only the new album text and links switch language.

- `src/watch/sim/album.ts` derives pictures without writing to the save. The worker sends the album once and again when its inputs change, including during passing stages. Portraits use the roster bands in `sim/age-band.ts` and stable appearance from cast IDs, names, sex and look. Children inherit features from recorded parents or guardians. Anonymous cries carry a watcher ID internally, so the ticker and night log check the visible text before drawing a face.
- The chronicle dates births, departures, arrivals and thaws. A completed watch without a post counts toward Gate in `sim/actor-world.ts`. Thaw captions therefore omit the Gate location. Individual counts and exact minutes stay out of the album. Farewells keep their own kin list. A finished night can add the first refusal per person and request type that winter or a recorded return after going down.
- `ui/Portrait.tsx` redraws Hold Still's shapes as static SVG. The Ink and Ember settings tint the sky. The map keeps its existing visibility rules. `ui/Album.tsx` owns the captions and reader.
- `sim/album.test.ts` pins the pre-change scenario 31 dawn hashes from d514d5dd. `ui/clarity.test.ts` exercises opening, filtering and closing the album with the worker mocked. Check the layout and dialog focus on a phone separately.

## Own words, the night record and the way into the second year, 2026-12-15

No rule changed, and the scenario is still 31. Three whole first winters (seeds 3, 7 and 11, posted to match the threat, lantern used) gave exactly the same grain, places, notes, wounds and tallies on every night before and after.

- `sim/own-words.ts` holds what each founder says, at dawn, when asked, and at night. Later arrivals share one pool, and a line belongs to the first person who says it that winter (`state.spoken`, emptied when a winter starts). Someone with no line left says nothing. `shared-lines.test.ts` fails when two people share a sentence, with names, walls and raiders taken out. To add a line, put it under one person and run that test.
- The answer about the night takes the weightiest thing that happened, not the latest. A person who ran home says what was near the house (`NightNote.beast`).
- `state.nightLog` keeps every message of the night, and every pull of the bell. `state.alerts` is still the short list that the picture reads. `toneOf` gives the colour: grain gone or someone hurt is strong, going home to bed is plain.
- `sim/ahead.ts` writes the thaw page's words on the granary and gives one reason to go on. Its numbers come from the constants in `season.ts` and `life.ts`.
- The picture stays through the thaw and the open seasons. `SceneState.bare` says how much snow is gone, and `unsnow` in `ui/scene/color.ts` changes the colours. The fair and the last page of a part still have no picture.
- The rest of the winter counts down the days to the thaw. The first winter opens on day 60 of the year, so "Day 75 of winter" meant nothing to a player.

Left for later: lab-p698 (kindness remembered), lab-unzt (night buttons), lab-4dj1 (night 3 and empty stretches), lab-irul (pause at night), lab-mnh2 (small faults).

## The first winter and the second year, 2026-12-15

Decisions by the coordinator: the second year stays a true one, lived day by day. Skipping it with numbers made the village drift, and a "time passes" input is a framework project of its own (bead lab-x301). Old saves may break in this game. Scenario 30 refuses every earlier one.

Two faults, both in the game's own rules for days nobody plays:

- A newborn lost 0.025 of its health a day in a hungry spring and stood at 0.30 after 26 days. It ate the hungry ration of 0.35, and an infant needs half as much again as an adult. Children under two are now nursed and do not go short. The hungry ration also lasted until the next winter; it now ends with the harvest (day 285).
- Newcomers owed up to 44 hours of sleep. They came awake at midnight, had no breakfast, and at nine in the evening were in a break (`affect/crisis`), which vetoes every offer. Sleep was offered only then, so they stood awake all night, and so on the next day. People awake at midnight and at three are now offered the rest of the night, and breakfast and supper no longer depend on having slept and worked.

Two facts about the framework made the second fault worse. They are reported here and not changed: the default break vetoes sleep too, and sleep owed is repaid only below a sleep pressure of 0.2, so a night of nine hours repays about 0.6 hours.

A whole second year under the new rules, lived in a browser: everyone in full health at the next winter's dusk in both villages, the child born in it included, and at most 6.2 hours of sleep owed.

The first winter shows neither. At the thaw, three seeds had nobody owing sleep and everyone in full health (before these fixes). Nobody can be born in the first winter, and families arrive at its end.

The refusal "unresolved positive doze eligibility" was not seen in this game, and cannot come about while two things hold: everyone is upright, and the game never sends `ambient-context`. The framework asks the question only of people who sit or lie down to doze. `worker-doze-refusal.test.ts` puts the refusal in by hand at three night starts and through the next day.

## The last nights of the first winter, 2026-12-15

What empties the granary: raids, and nothing else. No rule takes grain for food during the six nights. The village eats its 4 or so sacks, and sows 4 more, at the thaw. Under the old rules the early raids were as large as the last one, and from night 4 a cap held a night to 3 sacks, so the last night was one of the smallest losses, or none.

Decisions, all in scenario 31:

- The raids grow. `WAVE_SIZE` in `sim/night.ts` gives the raiders in each of a night's two waves. On the last night a second band of the other kind comes at the same time as one of the waves, at a second wall that the scout names. The cap on a night's loss is gone from the first winter; later winters keep theirs.
- An empty granary sends the raiders to the homes (`sim/home-raid.ts`). One raider who gets over goes to the nearest home with someone in it and hurts one person, a grown person before a child. Two homes a night at most: by then the village has barred its doors. So the third and later raiders over an empty granary cost nothing that night.
- If the spring is hungry, hunger takes first someone who was hurt at home.
- The dusk page says what the raid could take, or who is at home and behind which wall, and what last night's watch stopped and lost (`sim/stakes.ts`).
- A reason for turning the Keeper down comes from `decidedBy`, the thing that separated the choice from the thing asked. `suggestion.reason` is only the strongest point of what they chose. "unavailable" has one cause in this game: someone stood in the place. When the simulation gives no reason, the line says so.

Measured over seeds 1 to 20, whole first winters, before (scenario 30) and after (31). "Careful" posts to the scout's word and then only watches. "Careless" leaves the standing posts. "Taught" posts like the careful one, moves the lantern to what it hears, rings the bell and answers cards.

| | careful before | careful after | careless before | careless after | taught before | taught after |
|---|---|---|---|---|---|---|
| Sacks at the last dusk, mean | 6.5 | 8.6 | 1.1 | 0.9 | 9.7 | 15.7 |
| Winters with grain at the last dusk | 19 | 19 | 4 | 5 | 20 | 20 |
| Sacks lost on the last night, mean | 2.5 | 5.7 | 0.6 | 0.9 | 2.5 | 4.9 |
| Winters fed at the last dusk, hungry at the thaw | 5 | 11 | 1 | 2 | 3 | 2 |
| Hungry at the thaw | 10 | 13 | 19 | 20 | 3 | 2 |
| Someone hurt at home | 0 | 8 | 0 | 20 | 0 | 0 |
| A death from hunger | 4 | 8 | 15 | 13 | 0 | 0 |

A first version had one raider more in half of the waves on nights 2 to 5. It left careful play with grain at the last dusk in 5 winters of 9.
