# The Night Watch handoff

The game came from `apps/site/src/watch/` in `adam0white/human-framework`. Its imported source commit is `e233e9ead9dcc085be148877d69d6fd250be41d8`. The original page is `https://human.adamwhite.work/watch/`.

Live verification and the central story shelf update are pending. The menu's checked release record still refers to the original release. Chronicles belong to the origin that saved them. Keep the original page available for returning players and file exports.

The play host sends browser visits through the site's move page to Pocket Picnic. The pinned Lab client supports character continuity and automatic release stamps on the play host. Verify those features on Pocket Picnic with an updated shared Lab release before switching the story shelf.

This paragraph records the migration. Opening a page now lives it once instead of twice; see "Waits" in the README. The cold-restore test reached its 30-second timeout in the builder sandbox on both the original and migrated source. Full qualification, the real-browser smoke and clean bundle assembly need the coordinator run.

## The first winter and the second year, 2026-12-15

Decisions by the coordinator: the second year stays a true one, lived day by day. Skipping it with numbers made the village drift, and a "time passes" input is a framework project of its own (bead lab-x301). Old saves may break in this game. Scenario 30 refuses every earlier one.

Two faults, both in the game's own rules for days nobody plays:

- A newborn lost 0.025 of its health a day in a hungry spring and stood at 0.30 after 26 days. It ate the hungry ration of 0.35, and an infant needs half as much again as an adult. Children under two are now nursed and do not go short. The hungry ration also lasted until the next winter; it now ends with the harvest (day 285).
- Newcomers owed up to 44 hours of sleep. They came awake at midnight, had no breakfast, and at nine in the evening were in a break (`affect/crisis`), which vetoes every offer. Sleep was offered only then, so they stood awake all night, and so on the next day. People awake at midnight and at three are now offered the rest of the night, and breakfast and supper no longer depend on having slept and worked.

Two facts about the framework made the second fault worse. They are reported here and not changed: the default break vetoes sleep too, and sleep owed is repaid only below a sleep pressure of 0.2, so a night of nine hours repays about 0.6 hours.

A whole second year under the new rules, lived in a browser: everyone in full health at the next winter's dusk in both villages, the child born in it included, and at most 6.2 hours of sleep owed.

The first winter shows neither. At the thaw, three seeds had nobody owing sleep and everyone in full health (before these fixes). Nobody can be born in the first winter, and families arrive at its end.

The refusal "unresolved positive doze eligibility" was not seen in this game, and cannot come about while two things hold: everyone is upright, and the game never sends `ambient-context`. The framework asks the question only of people who sit or lie down to doze. `worker-doze-refusal.test.ts` puts the refusal in by hand at three night starts and through the next day.
