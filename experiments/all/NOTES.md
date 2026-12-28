# The root page (all games)

## 2026-12-28 — Two rows, room navigation and saves

Exile appears in Story, Solo and With a friend. A successful story choice
sets a local mark for Once upon a time. A charter completes a campaign
for The last page. A timed trial shares the win counter but cannot
complete a campaign. Neither the badge reader nor account sync needs
to read the full resident simulation.

The full Picnic catalogue uses two rows of nine in its existing order. Short filters can use one row. The initial layout
keeps every game visible, with targets 44 px high and one ninth of the screen wide below 396 px. Up and Down move
between rows. Keep the selected title the same weight as its neighbours. At 1024 px a heavier “Know Each Other” wrapped
and pushed the bottom edge off screen. The `games strip` check in `../kit/check/pages.mjs` exercises that case.

Each room keeps its own address and native links. During a room change the entry modules can hold first paint while
they draw the page. `site.js` releases that hold after 200 ms if a module stalls. The room bar stays usable, and direct
visits need no wait for a transition. A tap on the current room keeps the page. Returning to Picnic from another room
restores the List offset for the selected filter. Explicit links and browser history keep control of their own positions.
The `rooms` check covers Back, tab changes, English and Turkish, and the public experiments link in Party and Settings.

On `/you/`, checking the account leaves newer saves waiting for the player to choose. Browser saves support file
backup without sign-in. A failed read offers a retry. An unsupported save stays visible with its limits. The account
check in `../kit/check/account.mjs` creates a legacy Exile household and verifies both revisions by file and through
the local account Worker. It checks for private data and tests recovery after an interrupted write. New households
stay in that browser. The account page links to Households in Exile for file export. The original Unity campaign,
field album, Story mark, party reminder and private party access stay in the browser.

## 2026-12-22 — Title, mark and install

- **Title.** The owner picked from five looks and asked for all of them together: lighter, raised ember (4), a slow firefly drift (5), mint “party” (3) and the breathing ember (2). One name in every language. PR 1110.
- **Mark in games.** `kit/mark.js` puts the title in small after each game's hub link, on a plum pill where the background is light, and hides itself where it does not fit. Preview other looks with `?mark=2|3|4`. PR 1116. Not in Lantern, The Two Voices, Haul or Crumbwar.
- **Install.** Settings has an Install entry (the browser's own offer is kept for that press; iPhone Safari gets a how-to) and the Offline section lists games with a copy on the device. The service worker did not change. Downloading a game ahead of play, and Safari revalidation, are held on branch `feat/install` (bead lab-wxtv has the review findings). PR 1119.
- **Lesson.** Code that runs in the hub's first card or inside a game should not assume `requestAnimationFrame`: the hub's VM tests have none, and Glance's clock test replaces it. Both failures were found only by hosted CI.

## 2026-12-22 — Picnic badges (lab-6al)

The chip shares Continue’s row. A first visit shows the game count beside it on phones. `/#badges` opens a scrollable
dialog, also linked inside Party’s sticker book. Compare `/?badges=1#badges` (stitched patches, default), `2` (enamel
pins) and `3` (star orbits). The choice lives in sessionStorage for this tab. Each look uses the same 28 drawings
in `badge-art.js`. Four combinations show a question mark and a hint until earned.

- The chip counts only known awards. With no cached awards it shows a dash until the reader has a count.
  `badge-chip.js` loads the sheet after paint or on demand. A stylesheet error or 1.5 s timeout leaves a
  readable list and the next press retries. Badges ignores open dialogs and closes when another dialog
  opens or the hash leaves `#badges`. Settings and language requests keep their own handlers.
- `badge-store.js` checks for absence before writing `hub:acct:badge:<id>` (first observation in ms) or
  `hub:acct:badge-seen:<id>` (`1`, after at least half the icon is visible). Failed writes retry from page
  memory. An award cannot overwrite a different award. Picnic saves the 3, 7 and 30 day milestones from
  either run before `hub.js` writes the new streak. The startup test in `scripts/room-history.test.mjs`
  records that write order with animation frames disabled.
- At `origin/main` (`60a7d535`), `kit/account.js` calls `splitBundle`. In `kit/account-sync.js`,
  `accountGroup` excludes `/^hub:acct:/` via `ACCOUNT_NEVER`. Same-browser host moves copy each missing
  site key and keep destination values. Badge changes alone do not restart a completed move
  (`kit/move.js`, `importSite` and `moveDigest`). Main has no earlier badge record to migrate.
- `badge-dailies.js` checks the nine games’ results against the same saves that supply the tiles.
  A feast needs all open dailies today or one saved day common to all open dailies. A date alone earns
  nothing. Zero points, zero wheat and a Night Flock win with no stars count. Party records membership.
- Crumbwar records admission only (`workers/crumbwar/public/crumbwar/client.js`). It contributes to no badge.
  The tour counts 14 games, Complete set counts 38 stickers and Crumb patrol includes Cinderhill. The sticker
  rules stay the same. `hub:results` includes some restarts, so the milestones count rounds played.
- A Rope ending needs a completed season. Murmur keeps Dilan’s `murmur-finished-v1` across restarts
  (`campaign/call/save.ts`, `bothFinished`). Halil’s h2 tap log proves an ending when replay reaches the
  last page. An overlapping refresh queues one more scan. Enumeration and each database have separate
  two-second limits for badges. Failed reads retain the affected story’s earlier evidence.
- Focused checks live in `scripts/badge*.test.mjs` and `scripts/sticker-saves.test.mjs`. Dialog and observer
  tests use Node doubles. Phone layout, native dialogs and Turkish copy await a device or player check.

## 2026-12-16: Four rooms

The owner picked "Four rooms" from nine proposals: "1 is good enough to start from. Top bar should say our brand, and then it still has a place for account and setting cog. Change the News to be a better hub or something to host current things we have. Improve the today view. Polish."

Four pages share one top bar and one tab bar (`all/rooms.css`, `all/rooms.js`): Pocket `/small/`, Picnic `/`, Daily `/today/`, Party `/party/` (names changed 2026-12-16, below; the addresses stay). They are real pages, not views of one page: each keeps its address, its own small script and its own security policy, and the browser's Back works with no code. The crossfade between them comes from `@view-transition` in each page's head (from the stylesheet, Chromium refused it on 15 of 36 presses; from the head, on none).

Rules:
- **One screen.** From 360 by 660 up, a room does not scroll, in either language, with any filter or view. `pages.mjs` `rooms` measures it at eight sizes. A phone on its side and the 320 px phones may scroll; List scrolls.
- **Top bar:** the site's name, Account, the Settings cog; the language globe from 700 px. On a phone the language is in Settings, and so are Motion, Music and Sound.
- **Tabs:** along the bottom under 900 px, in the top bar from 900 px. Daily shows how many dailies are left to play, then the hours to the next ones. Party shows a dot when there is news since it was last opened (`hub:party`, a time) or, before that, since the last visit.
- **Games** holds the filters, List, the Continue row, the picture and the picks. The small-games card, the shelf, the two-minute pick, the news line, the Today row and the footer left this page; Party and Settings hold them. `today/strip.js` is deleted.
- **Party** (`experiments/party/`) is what News became: the newest entry with a picture, the week's shared river, and four tiles (round two, below, changed them) that open as sheets with an address (`/party/#tables`). The room itself names no player.
- All four rooms name `pocketpicnic.party` in their link previews and canonical address, as the root already did.
- `/today/?club=CODE`, the address every club link has carried, goes on to `/party/` with its query.

Decided without a variant round, so the owner may want to change them: the name Party, the globe inside Settings on phones, and no names under the small games' picks on phones. A native speaker has not read the new Turkish words.


### Round two: names, numbers and the picnic (2026-12-16)

The owner: "Gamify and make it more fun. Add notification number like remaining items on today. See if there's a better name, like Daily. Or a countdown right there. Rename small games, too. [...] the News can include other stuff from the current version, like friend groups, news, and what else. Get reviews to improve it further."

Two outside design reviews before building and two after. What was decided:

- **Daily / Günlük** (was Today). The tab's label never changes; its badge is the number left (amber), and with none left the time to the next games ("22h", teal). Both first reviews rejected a countdown as the label: it hurts scanning and changes width. The page counts down to the minute. It ran to the second at first; both second reviews read that as a deadline.
- **The tabs read as the site's name.** The owner, the same evening: "Maybe the tab names can be Pocket Picnic (dot) Party, then? With pocket being the small games and picnic the default tab." So Pocket / Cep is `/small/`, Picnic / Piknik is `/` (second in the row, still the page the site opens on), and Daily / Günlük is the dot: a disc that holds its number. Considered before that: Snacks, Minis, Bites. "Small games" stays as a plain description in code, notes and older news.
- **The feast** (`today/picnic.js`; players do not see the word picnic there, since Picnic is the main games' tab): each daily played brings its own food, one visitor a day, a share line with foods and no score. Only today exists: no streak, no past days, nothing lost. A tile not yet played shows the food it brings. A new daily needs a food (`scripts/picnic.test.mjs`).
- **Party**: the shared river first, then Your clubs, Today's scores, Sticker book, With a friend, then the news. The sticker book (`party/stickers.js`) replaces the shelf, same address `#shelf`: one sticker for every game, earned by opening it, read from the same evidence as Continue (`all/played.js`, and for small games Pocket's `mark()`). The two-minute pick is gone; Surprise me in Pocket does it, with a shuffle.
- Not taken from the reviews: moving the next unplayed daily into the large place (the owner: do not change the order of dailies), clearing the badge when all are played (the owner asked for a countdown), pages or tabs inside the sticker book (the sheet scrolls; the rooms do not), translating game names that are names.

### Round three: room fit, wordmark and icons

- The owner moved the English ember before “party” and kept the Turkish ember first. Tabs use lowercase italic serif, with the Daily label quieter than its disc. Picnic’s view button pictures the view it opens. Continue restores the visit line approved on 2026-12-09.
- Daily keeps all nine tiles in catalogue order. A locked tile opens its game and names the unlock. The badge, dishes and feast count only unlocked dailies. The river shows the shared best until the device has a result. Desktop dishes use three rows across the cloth.
- Pocket fits 24 icons in three rows on phones and four where the side panel has room. The game strip, Continue, Pocket picks, news, stickers and wide Three tonight use the shared game icons. Unearned stickers are dim with dashed borders.
- After player review, Pocket and Party award stickers from finished runs, daily results or game progress. An opening can still show the quiet “Opened” mark. The book presses the newest unseen sticker once per tab session when opened.
- Picnic and Pocket read their tab session's view and game slug before drawing. Links can choose a filter, view or game explicitly. Existing saved deck positions are read for older sessions.
- Party’s river text wraps in one column. Its footer includes the Firefly jar, loaded on press. The jar explains the first press, describes what appears and can be refilled. The short Discord label leaves room for the jar.
- The short-phone Trailer uses a smaller picture overlap. The preload check reads the external head module and still compares the browser’s image request attributes in both views.

## 2026-12-08 — Experiments index retired (lab-y99)

The old `/experiments/` page and its two aliases send a 302 to `/` with the query intact. The catalogue stays at `/experiments/catalog.js`. The root and feedback menu drop their links to the retired page. A static fallback sends visitors to the root when the site runs without the redirect handler.

| Offline measure | Before | After |
|---|---:|---:|
| `/experiments/` HTTP status | 200 | 302 |
| Root fallback links to `/experiments/` | 1 | 0 |
| Sitemap entries for `/experiments/` | 1 (35 total URLs) | 0 (34 total URLs) |
| Feedback menu entries for `/experiments/` | 1 | 0 |
| Stand-alone experiments and trials | 0 and 0 | 0 and 0 |

The routing tests cover the slashless address, the directory address and `index.html`. The asset router was checked with a stub asset store. The phone check (`experiments`, `kit`, `small`, `ant-promotion`) passed on Chromium and WebKit, including the redirect from `/experiments/?lang=tr&src=friend` to `/?lang=tr&src=friend`. This change has no game simulation to measure.

## 2026-12-04 — Body Defense and Intern to CEO join the main games

The owner said, “I think it's time to move both to root, they were never short or small to begin with.” Both solo games join the end of the main list in English and Turkish, with their own titles and previews. Their addresses stay `/defence/` and `/intern/`. The [small-games notes](../small/NOTES.md) record the December 4 UTC cutover and its effect on the ranked draws.

The two cards still need a browser check at 390 px in Trailer and List.

## 2026-12-01: sweep of the root, /small/ and /experiments/ (language on Back, layout shift, zoom, names, player words)

Found by playing the three pages in Chromium (Pixel 7) and WebKit (iPhone 13) at 320x568, 390x844, 844x390 and 1920x1080 in both languages, and by Lighthouse 12.6 on a local copy served with the production cache header. Each fix has a check in `kit/check/pages.mjs` that was shown to fail without it.

- Back undid a language chosen on another page. Root in Turkish (address `?lang=tr`), open Small games, press EN, press Back: the root read `?lang=tr` from its old address, showed Turkish and stored `tr` again. Fix in `kit/i18n.js`: on a page reached by Back or Forward (navigation type `back_forward`), the stored choice wins over the address; the root and /small/ then correct the address. A page restored from the back-forward cache (iOS Safari; the check browsers do not keep pages there) runs no script, so the root, /small/ and /experiments/ re-read `kit:lang` on `pageshow` with `persisted`. The check simulates that event; a real iPhone is not verified.
- /small/ moved on load: every word there comes from `main.js`, so the first paint was an empty header and heading, and the deck heading and footer jumped when the words came (layout shift 0.24 on a phone with the script 600 ms late; Lighthouse 0.25 phone, 0.59 desktop). The page is now held out of sight until the first drawing (shown after 4 s should the script never run), as the root already does for its cards.
- /small/ blocked pinch zoom (`kit/zoom.js` noZoom, meant for game canvases, set maximum-scale=1 on a page of words). It now keeps double tap off with `touch-action: manipulation` only.
- The language buttons on the root and /small/ were named "Türkçe" while they show "TR", so a voice command that says what it sees did not find them. The name is now "TR · Türkçe" (in Turkish "EN · English").
- /experiments/ had no icon, so browsers asked for /favicon.ico (a 404 in the console). It now uses the root's icon.
- Player words differed between the root and /small/. Two variants per item (the two pages' words), judged blind by one fresh judge with the criteria: understood at once, accurate, short at 320 px, idiomatic. Picks: "2 on one phone" (over "Two on one phone"), "Friends by link" (over "A friend by link"), "Tek kişilik" (over "Tek başına"), "Tek telefonda 2 kişi" (over "Tek telefonda iki kişi"), "Davet bağlantısıyla" (over "Bağlantıyla arkadaş"). "Çevrimiçi" on /small/ is now "Çevrim içi", the TDK spelling the root already used.

Looked at and left:
- The loops (384 or 480 px) show at up to 512 CSS px on a computer. Wider needs a new capture, not a re-encode (see Tried and dropped), and the owner approved the current loops after the last round. Considered, not done.
- Lighthouse flags low contrast on /small/'s side cards in the deck: they are dimmed to half opacity on purpose; the card in the middle passes.
- The Today row's link fails Lighthouse's label-in-name check (its name "Today: …" does not contain the words shown). Left to that row's owner.

Lighthouse 12.6, median of 3, local copy with the production cache header, before → after (perf / a11y / best practices, CLS):

| Page | Before | After |
|---|---|---|
| / phone | 98 / 100 / 100, 0 | 98 / 100 / 100, 0 (run alternately with main, 3 each: TBT 0 vs 0–93 ms, LCP about 2.0 s both) |
| / computer | 100 / 100 / 100, 0 | 100 / 100 / 100, 0 |
| /small/ phone | 99 / 91 / 100, 0 | 99 / 96 / 100, 0 |
| /small/ computer | 78 / 91 / 100, 0.59 | 100 / 96 / 100, 0 |
| /experiments/ phone | 100 / 100 / 96, 0 | 100 / 100 / 100, 0 |
| /experiments/ computer | 100 / 100 / 96, 0 | 100 / 100 / 100, 0 |

Lighthouse gives the label-in-name audit no weight, so the button names change no score (the language buttons no longer appear in it); /small/'s a11y rise is the zoom fix. Its remaining item is the dimmed side cards' contrast. The machine was heavily loaded, so timings vary by several hundred ms between runs; the scores and CLS were steady.

## 2026-11-29 (later): Wall deleted, Trailer by default, List beside Motion, a visible filter, copy by blind judging

The owner's words: "Delete Wall. Default to trailer. Move the choice at the bottom to near Motion control, to switch to the list view. ... Follow a similar process to rewrite descriptions and tags and order. Motion is disabled for me (works and looks good at [another person]'s iPhone); when reduce motion is on, default to off of course, but still give the option. ... the filters look confusing at first since all applies to lantern and thus it doesn't change things visibly. Change title from All Games, too; as well as writing a better description for HF (no need to say another website); maybe both with a similar due process."

### Pass lines (written before the change)

- No Wall look in `index.html`, `hub.js` or `hub.css` (a stored `wall`, like `stage`, opens Trailer and is stored as `trailer`); no look switch at the foot of the page.
- Trailer is the default. A List switch sits beside Motion: same row, same pill, `aria-pressed`, keeps the keyboard focus, remembered on a reload.
- Less motion (or Save-Data, or less data): stills by default and no loop fetched; Motion is a plain switch (no `aria-disabled`); a press plays the loops, and the visitor's choice either way is kept on later visits.
- A filter press visibly changes the page at once, with no animation needed: a count on the screen ("All 7 games", "3 of 7 games") and the strip under the Trailer holds only the matching games.
- At 320x568 and 390x568, in English and Turkish: title one line, filter one row, List and Motion on one row inside the screen with 44 px targets, the count on the first screen, the first game's name and Play on the first screen.

### What changed

- Wall is gone (code, CSS, strings). `look` = `trailer` (default) or `list`, key `all:set:look`; `wall` and `stage` are rewritten to `trailer` (`hub.js`, and the preload script in `index.html`).
- The footer "Page look" switch is replaced by a List switch (`#view`) beside Motion, in a `.tools` group in the head row. Pressed shows the list; it is filled like a pressed filter.
- Motion: the visitor's own press, read from `all:set:previews` (the kit writes that key only on a press), wins on this visit and later ones; without one, the loops play unless the device asks for less motion or less data. Under that default the switch's tooltip says why it is off. Save-Data and prefers-reduced-data are treated like reduced motion: a default, not a lock.
- The filter. Chosen: a count in words on the screen under the filter, plus the Trailer's dots turned into a strip of small pictures of the matching games (the 200 px stills), so the strip visibly shrinks (7 to 6, 3 or 3) even while Lantern stays the game showing; a 0.32 s fade of the count and the games, none under less motion. Why this over the other ideas: the count is the one signal that works in both looks and with no motion; the strip shows which games were dropped and doubles as a better picker than anonymous dots. Rebuilding the queue so the first slide changes was rejected: Lantern, the easiest game, would stop being the first thing a visitor sees whenever a filter is used, and the game would jump away from what the visitor was looking at. Dimming non-matching games was rejected: dimmed pictures in a picker still look pressable.
- The Trailer now measures its height again a frame after a resize (a phone that turns could keep the old height and push Play off the screen).
- One line per game for both looks (the catalog's line, Turkish in `FACTS.tr`); the short/long split and `short`/`trShort` are gone. Lantern keeps "Start here" on its slide and also gets the tag "Endless river".
- The experiments page's back link names the new title.

### Copy: process, candidates, votes and winners

Five things were rewritten: (a) the page title, (b) the Human Framework card's line, (c) each main game's line, (d) each game's tag, (e) the order of the games. Writers got one fact sheet (each game's rules, modes and players from its code and NOTES, the Human Framework site's own words read from its rendered home and games pages on 2026-11-29) and the criteria: clear to a stranger in 3 seconds, specific, true to the game, warm not hype, short; title at most 16 characters (one line at 320 px); tags must not repeat who plays; Exile keeps "Best on a computer".

- Writers: A (the builder, first model family), B and C (two models of a second model family). Each wrote 4 titles, 4 HF lines, 3 lines per game, 3 tag sets and 3 orders. Identical candidates were merged and credited to every writer who wrote them.
- Judges: judge 1 (a fresh agent of the first family, given only the packet) and judge 2 (the second family). The builder did not judge. The packet listed each category's candidates shuffled (seed 20261129) with no authors. Each judge gave a first and a second pick per category.
- Scoring, fixed before the votes were read: first pick 2 points, second 1, summed; a tie goes to more first picks, then to the shorter text. Ties decided by length: Haul line, Crumbwar line, Lantern tag, Crumbwar tag, order.
- Turkish: translated from the winners after judging (not judged). Title "Bir oyun seç".
- The fact sheet showed the old lines and tags as context; some candidates repeat them ("Real-time strategy", "45-second duel"), and both judges picked those.

Winners: title "Pick a game" (3 pts, all three writers); HF line "Run a kitchen or lead a climb. The people you guide can say no." (B, 4 pts: both judges' first pick); lines: Lantern B/C 4, Ant Promotion B 3, Sky Kitchen B 4, Cinderhill A 4, Exile B 4, Haul A 2 (three-way tie), Crumbwar A 2 (tie); tags: Endless river (tie), About 52 animals, Cart to restaurant, Real-time strategy, Best on a computer (fixed), 45-second duel, Bots fill the room (tie); order (tie, C): Lantern, Ant Promotion, Sky Kitchen, Haul, Cinderhill, Exile, Crumbwar.

All candidates, with writers and points:

**title** (winner: Pick a game; judge 1 picked 6 then 1, judge 2 picked 3 then 6)

1. Games to play (A; 1 pts)
2. Game room (C; 0 pts)
3. Browser Games (B, C; 2 pts)
4. Games (C; 0 pts)
5. Seven games (A; 0 pts)
6. Pick a game (A, B, C; 3 pts)
7. Game Collection (B; 0 pts)
8. Games to Try (B; 0 pts)
9. Play now (A; 0 pts)

**hf** (winner: Run a kitchen or lead a climb. The people you guide can say no.; judge 1 picked 4 then 11, judge 2 picked 4 then 1)

1. Run a kitchen where your staff can disagree, or care for an apartment building in Istanbul. (C; 1 pts)
2. Play 11 stories where the people you guide make their own choices. (B; 0 pts)
3. Spend a week as one of two voices in Dilan’s head, or look after an apartment building. (B; 0 pts)
4. Run a kitchen or lead a climb. The people you guide can say no. (B; 4 pts)
5. Choose from eleven Human Framework stories where the people you meet make their own choices. (C; 0 pts)
6. Play stories where people weigh your advice against their own needs and duties. (B; 0 pts)
7. Lead five people up a mountain. You suggest what to do, and any of them can say no. (C; 0 pts)
8. Short stories with characters who weigh your advice against their own needs, and sometimes refuse. (A; 0 pts)
9. Stories where the people you guide can say no: a caretaker, a kitchen, a mountain rope. (A; 0 pts)
10. Guide a village, a kitchen or a climb, where every person can disagree with you. (A; 0 pts)
11. Eleven stories about people who decide for themselves. You suggest; they answer. (A; 1 pts)
12. Spend a week as one of the two voices in Dilan’s head, or guide a village through many winters. (C; 0 pts)

**line:Lantern** (winner: Steer a little boat down a dark river and keep its flame lit until dawn.; judge 1 picked 3 then 1, judge 2 picked 3 then 8)

1. Carry a flame downriver through the night. Each dawn opens a harder night. (A; 1 pts)
2. One thumb steers a boat with a lantern past rocks and ice to reach dawn. (A; 0 pts)
3. Steer a little boat down a dark river and keep its flame lit until dawn. (B, C; 4 pts)
4. Keep your boat’s flame lit to reach dawn, then face a harder night. (B; 0 pts)
5. Light embers along the river to keep your boat’s flame alive until dawn. (C; 0 pts)
6. Steer a small flame down a dark river and keep it lit until dawn. (A; 0 pts)
7. Dodge rocks and ice as you carry a flame downriver. (B; 0 pts)
8. Dodge rocks and ice as you carry a flame downriver through the night. (C; 1 pts)

**line:Ant Promotion** (winner: Start as an ant, eat weaker animals, and pick what you become next.; judge 1 picked 8 then 1, judge 2 picked 5 then 8)

1. Every animal shows its power. Eat the weaker ones, run from the rest. (A; 1 pts)
2. Start as an ant. Sneak up, eat, and promote yourself up 18 levels. (A; 0 pts)
3. Eat weaker animals and run when a stronger one comes after you. (B; 0 pts)
4. Hunt what’s weaker. Flee what’s stronger. Get eaten and you lose a level. (C; 0 pts)
5. Start as an ant. Eat weaker animals and choose what you become next. (C; 2 pts)
6. Use the power numbers to see what you can eat and what can eat you. (B; 0 pts)
7. Creep up behind weaker prey, then pick one of three animals to become. (C; 0 pts)
8. Start as an ant, eat weaker animals, and pick what you become next. (B; 3 pts)
9. Eat animals weaker than you, then choose the animal you become next. (A; 0 pts)

**line:Sky Kitchen** (winner: Catch falling food on a tray and cook it to fill guests’ orders.; judge 1 picked 5 then 2, judge 2 picked 5 then 4)

1. Catch what the order asks for, chop and fry it, then ring up the guest. (A; 0 pts)
2. Catch what’s on the ticket, then chop, fry or blend it to fill the order. (C; 1 pts)
3. Catch potatoes on your tray, cook them and ring up the bill. (C; 0 pts)
4. Food falls from the sky. Catch it, cook it, serve it, earn tips. (A; 1 pts)
5. Catch falling food on a tray and cook it to fill guests’ orders. (B; 4 pts)
6. Catch falling ingredients, then swipe to chop or hold to fry. (B; 0 pts)
7. Catch the ingredients on a guest’s ticket, then cook and serve them. (B; 0 pts)
8. Catch falling ingredients, cook them, and grow a food cart into a restaurant. (A; 0 pts)
9. Slide your tray past falling cans to catch the ingredients your guest wants. (C; 0 pts)

**line:Cinderhill** (winner: Dig a nest, draw scent trails to food, and outlast a rival ant colony.; judge 1 picked 8 then 2, judge 2 picked 8 then 9)

1. Raise workers and soldiers underground and hold the paths against a rival nest. (A; 0 pts)
2. Dig a nest, raise soldier ants and hold the food paths against a rival colony. (C; 1 pts)
3. Draw scent trails to food and send soldiers to defend the paths. (C; 0 pts)
4. Dig tunnels and defend your ants’ paths to food. (B; 0 pts)
5. Raise workers and soldiers underground. Keep the trails open to outlast a rival. (C; 0 pts)
6. Ant colony strategy: dig, forage, defend, and outlast the colony next door. (A; 0 pts)
7. Draw scent trails to food, then hold those paths against a rival colony. (B; 0 pts)
8. Dig a nest, draw scent trails to food, and outlast a rival ant colony. (A; 4 pts)
9. Dig an ant nest, mark trails to food, and outlast a rival colony. (B; 1 pts)

**line:Exile** (winner: Build a forest camp, fend off a raid, then march on your brother’s keep.; judge 1 picked 6 then 5, judge 2 picked 6 then 2)

1. Build a hall and barracks, then parry sword blows when raiders come. (B; 0 pts)
2. Build a camp, hold it against a raid, then march on your brother's keep. (A; 1 pts)
3. Build a kingdom and choose whether to kill or banish your brother. (B; 0 pts)
4. Parry sword blows, fend off a raid and decide whether to spare your brother. (C; 0 pts)
5. Your brother framed you. Take up your sword and build a kingdom in the forest. (C; 1 pts)
6. Build a forest camp, fend off a raid, then march on your brother’s keep. (B; 4 pts)
7. Build a forest camp, defend its fire and march on your brother’s keep. (C; 0 pts)
8. A banished prince builds a forest kingdom, sword in hand. (A; 0 pts)
9. Framed by your brother, found a kingdom in the forest and take back the keep. (A; 0 pts)

**line:Haul** (winner: Split 20 ants between pulling a cracker home and gathering sugar.; judge 1 picked 5 then 2, judge 2 picked 6 then 2)

1. Send some ants to pull a cracker home and the rest to gather sugar. (B; 0 pts)
2. Split your ants between pulling a cracker home and gathering sugar for upgrades. (C; 2 pts)
3. Rope or sugar? Split your 20 ants and outscore the other colony. (A; 0 pts)
4. Slide to send more ants to the cracker rope. Leave a few to bank sugar. (C; 0 pts)
5. Split 20 ants between pulling a cracker home and gathering sugar. (A; 2 pts)
6. Drag a slider to split 20 ants between hauling a cracker and gathering sugar. (B; 2 pts)
7. A short tug of war between two ant colonies, decided by how you split your ants. (A; 0 pts)
8. Pull a cracker home and spend sugar to make your haulers faster or stronger. (C; 0 pts)
9. Pull a cracker home and buy faster or stronger haulers with sugar. (B; 0 pts)

**line:Crumbwar** (winner: Lead a colony in a busy room: carry food home, bite rivals, grow.; judge 1 picked 3 then 4, judge 2 picked 8 then 6)

1. Grab golden crumbs and race to complete goals. (B; 0 pts)
2. Carry food back to your colony and bite the ants that get in your way. (C; 0 pts)
3. Lead a colony in a busy room: carry food home, bite rivals, grow. (A; 2 pts)
4. Haul food in Classic, eat your way up in Feast or fight for the hill in Rush. (C; 1 pts)
5. Eat crumbs and smaller ants to grow, or race for golden crumbs in Rush. (C; 0 pts)
6. Bring food back to your colony and bite rival ants along the way. (B; 1 pts)
7. Join a room of ant colonies and race them for the crumbs. (A; 0 pts)
8. Carry food home for your colony or grow by eating crumbs and smaller ants. (B; 2 pts)
9. Many colonies, one picnic. Carry crumbs home in Classic, Feast or Rush. (A; 0 pts)

**tag:Lantern** (winner: Endless river; judge 1 picked 2 then 3, judge 2 picked 1 then 6)

1. Endless river (B; 2 pts)
2. Easiest to learn (A; 2 pts)
3. Start here (A, B, C; 1 pts)
4. First-person view (C; 0 pts)
5. One thumb (A; 0 pts)
6. One-thumb steering (B, C; 1 pts)

**tag:Ant Promotion** (winner: About 52 animals; judge 1 picked 3 then 2, judge 2 picked 3 then 4)

1. Sneak up from behind (B; 0 pts)
2. 18 levels (A, B, C; 1 pts)
3. About 52 animals (C; 4 pts)
4. Death costs a level (B; 1 pts)
5. 52 animals (A; 0 pts)
6. No animal twice (C; 0 pts)
7. Eat or be eaten (A; 0 pts)

**tag:Sky Kitchen** (winner: Cart to restaurant; judge 1 picked 3 then 1, judge 2 picked 3 then 1)

1. Four ways to cook (A; 2 pts)
2. Cash register (B; 0 pts)
3. Cart to restaurant (B, C; 4 pts)
4. 11 kitchen ranks (C; 0 pts)
5. 11 ranks to climb (A; 0 pts)
6. Earn tips (B, C; 0 pts)
7. Cook and serve (A; 0 pts)

**tag:Cinderhill** (winner: Real-time strategy; judge 1 picked 4 then 2, judge 2 picked 4 then 2)

1. Workers and soldiers (B; 0 pts)
2. Upgrade tree (B; 2 pts)
3. Colony builder (A; 0 pts)
4. Real-time strategy (A, B, C; 4 pts)
5. Strategy (A; 0 pts)
6. Colony missions (C; 0 pts)
7. Colony upgrades (C; 0 pts)

**tag:Exile** (winner: Best on a computer; judge 1 picked 1 then None, judge 2 picked 1 then None)

1. Best on a computer (A, B, C; 4 pts)

**tag:Haul** (winner: 45-second duel; judge 1 picked 2 then 6, judge 2 picked 2 then 6)

1. Ranked matches (B; 0 pts)
2. 45-second duel (A, B, C; 4 pts)
3. 45-second rounds (A; 0 pts)
4. 20 ants (C; 0 pts)
5. Triple sugar bonus (B, C; 0 pts)
6. Ranked ladder (A; 2 pts)

**tag:Crumbwar** (winner: Bots fill the room; judge 1 picked 6 then 7, judge 2 picked 5 then 4)

1. Six Feast ranks (C; 0 pts)
2. Busy rooms (A; 0 pts)
3. Six ranks in Feast (B; 0 pts)
4. Two-minute Rush (B, C; 1 pts)
5. Four-colony Classic (B, C; 2 pts)
6. Bots fill the room (A; 2 pts)
7. Three modes (A; 1 pts)

**order** (winner: Lantern > Ant Promotion > Sky Kitchen > Haul > Cinderhill > Exile > Crumbwar; judge 1 picked 2 then 9, judge 2 picked 1 then 8)

1. Lantern > Ant Promotion > Sky Kitchen > Haul > Cinderhill > Exile > Crumbwar  (why: The easiest game to learn comes first, followed by a hunt and a kitchen order to show the range.) (C; 2 pts)
2. Lantern > Sky Kitchen > Ant Promotion > Haul > Cinderhill > Crumbwar > Exile  (why: Easiest first, the gentle solo games next, then the duels and strategy, the computer-only game last.) (A; 2 pts)
3. Lantern > Ant Promotion > Sky Kitchen > Cinderhill > Exile > Haul > Crumbwar  (why: One-thumb games first, strategy and action next, online last.) (A; 0 pts)
4. Sky Kitchen > Ant Promotion > Lantern > Cinderhill > Exile > Haul > Crumbwar  (why: A tray catching falling food gives visitors an action they can recognize before they read the line.) (C; 0 pts)
5. Sky Kitchen > Haul > Lantern > Cinderhill > Exile > Ant Promotion > Crumbwar  (why: A guest’s order gives visitors a goal they can recognize before they learn the controls.) (B; 0 pts)
6. Ant Promotion > Sky Kitchen > Cinderhill > Lantern > Haul > Exile > Crumbwar  (why: This opens with a chase and puts a different game between each pair of ant games.) (C; 0 pts)
7. Ant Promotion > Lantern > Sky Kitchen > Crumbwar > Exile > Haul > Cinderhill  (why: Ant Promotion’s power numbers make the first chase easy to follow, and Lantern follows with one-thumb steering.) (B; 0 pts)
8. Lantern > Sky Kitchen > Ant Promotion > Haul > Exile > Cinderhill > Crumbwar  (why: Lantern is the quickest to learn, and the first three games show steering, catching, and chasing.) (B; 1 pts)
9. Lantern > Haul > Sky Kitchen > Ant Promotion > Cinderhill > Crumbwar > Exile  (why: Alternate quiet and busy games so the trailer keeps changing, and the ant games are not side by side.) (A; 1 pts)

### Checked

`phone.mjs experiments` on Chromium and WebKit (the check was rewritten for the two looks; see its comments). Shown to fail on the old page (`#view` missing), with Motion locked under less motion again ("less motion: a press turns the loops on"), with List as the default ("Trailer is the default look") and with the filter not redrawing ("the strip holds only the matching games"). Screenshots at 320x568, 390x844 and 1280x720, English and Turkish (Turkish with less motion), filter With a friend, both looks, Chromium and WebKit: no console errors, layout shift at most 0.003.

Not checked: a real iPhone with Reduce Motion on (the owner's case) and a real Android with Save-Data.

### Second-model review of the diff

Fixed after the review:
- On a phone, Tab reached the filter before List and Motion. The DOM now puts List and Motion first; from 700 px a CSS `order` keeps them on the right.
- Turning Save-Data on or off did not update Motion. The page now listens for `navigator.connection` changes.
- On a phone held sideways (667x375), Play sat below the first screen. This was also true on main. In landscape the picture's minimum height is now 150 px, so Play ends at 318 px. Measured in Chromium only; the check does not cover it.

Left as they are:
- Below 700 px, the List look plays no loops, but Motion still reads On. This is how it already worked.
- At 320 px the strip of thumbnails is below the first screen. Moving from With a friend to Online reads "3 of 7" both times. The count still changes when moving from All.
- The check does not cover Save-Data, blocked storage, landscape or the 700 px breakpoint.

## 2026-11-29: rebuilt with real previews, three looks and a players filter

The owner's words: "Rebuild the root page to have better presentation of the main games, maybe with webp gifs or images or animations.", "categorize the multiplayer and single player ones somehow" and "Get various reviews from Opus subagents to improve the page in multiple rounds."

Files: `index.html` (shell, with a plain list of the games for when the script does not arrive), `hub.js`, `hub.css`, `capture.mjs`, `previews/`. The check is the `experiments` run in `../kit/check/pages.mjs` (`node experiments/kit/check/phone.mjs experiments`); it covers this page and `/experiments/`.

### Pass lines (written before the build)

- Every MAIN game in `../experiments/catalog.js` has a card with a picture taken from the real game, its name, a line, who plays it, and at most one fact.
- Still under 60,000 bytes at 640x800; loop 4 to 6 s, under 400,000 bytes.
- First load fetches at most one loop. A visitor with less motion, Save-Data or the previews switched off fetches none.
- No sideways scroll and every control at least 44 px at 320x568, 390x844, 768x1024, 1280x720, in each look.
- Layout shift under 0.1 in each look at each size.
- Counts on the Small games and Experiments cards come from the catalogs. With no experiments the card is gone and `/experiments/` says so.
- Added after round 1: the first game's name is on the first screen at 320x568 and its name and Play at 1280x720; the filter is one row at 320 px in English and Turkish; a pressed control keeps the keyboard focus; without the script every game is still linked.
- Added for round 2: the filter (All, Solo, With a friend, Online) is one row with every button at least 44 px at 320 and 390 px in both languages; the lead's Play is on the first screen on a phone; the filter survives a reload and Back (`?who=`); a stored `stage` opens Trailer; the preload equals the first card's `srcset` and `sizes` in every look; a slow scroll fetches at most one loop; the motion switch stays focusable and says why when the device forces stills; no "0 trials" anywhere.

- Added for round 3 (written before the round 3 changes): from 700 px the Trailer shows the 4:5 picture whole (not cropped), no wider than 0.8 times the slide height and no wider than 56% of the slide, with the words in the other column and no word over the picture. Below 700 px only the name and Play lie over the picture, on a gradient at most 80 px tall; at 320 and 390 px in English and Turkish the words cover at most 30% of the picture. The Trailer turns when its loop has played once (twice when a loop is under 4.5 s): Sky Kitchen after about 6.7 s, Lantern after about 8.1 s, never before the loop's end; the look-ahead loop is fetched once, not twice. Under a filter with an odd count below 700 px the first card spans both columns. At 1280x720 the names of the six other games in Wall are on the first screen. `?who=single` and `?who=multi` open Solo and With a friend and the address says so. The Trailer's game survives a filter change, a reload and Back.

### Decisions

- Crumbwar stays in MAIN on the root page. `scripts/lab-catalog.test.mjs` requires it there; "unlisted" refers to the Human Framework site list and `noindex`, not to this page.
- Trailer replaced the Stage look on 2026-11-29. A stored `stage` maps to `trailer` (in `hub.js` and in the preload script of `index.html`).
- Round 3 (2026-11-29) reverses round 2's "cover with a per-game focus" from 700 px: the cover cut made a 312 to 480 px loop into a 960x478 slide, upscaled two to three times, with the words over 46% of it. The picture is now whole beside the words, over a blurred copy of itself.
- The Trailer reads each loop's length from the loop file itself (the WebP frame durations), so a recapture cannot leave a stale number in the page. `previews/sizes.json` also records it (`ms`) for people and for the check.
- Previews are served with `Cache-Control: public, max-age=3600` (`experiments/all/_headers`, lifted to the site's `_headers` by `scripts/build.mjs`). The file names carry no hash, so the cache is short.

### Previews

`capture.mjs` plays each game on the live site with pointer and keyboard input and writes, per game, `previews/<slug>.webp` (still, 640x800), `-m.webp` (320x400), `-s.webp` (200x250), `-loop.webp` (about 5 s), and for a game in `large` `-l.webp` (960x1200, only when the 2x screenshot is at least 960 px wide; Lantern, used by the lead and Trailer). Run it again after a game's look changes:

    PLAYWRIGHT=~/code/human-framework/node_modules node experiments/all/capture.mjs            # all
    PLAYWRIGHT=~/code/human-framework/node_modules node experiments/all/capture.mjs kitchen    # one game
    KEEP=1 ...   # keeps the raw frames and prints their folder

It needs ffmpeg, img2webp and cwebp. Every address carries `?labRunSource=agent`. Run one copy at a time. Look at every file before committing: timing differs between runs. `sizes.json` is merged per game on every run.

Method: headless Chromium (`--use-angle=metal --ignore-gpu-blocklist`, which is what lets the Unity build of Exile draw). The loop frames come from the browser's own screencast (CDP `Page.startScreencast`), at most 10 a second, each shown for as long as it was on screen. The screencast gives one pixel per CSS pixel, so a loop is as wide as the part of the screen it shows and is never scaled up. The still is a 2x screenshot taken just before the screencast starts, so the loop fades in over nearly the same picture (not the identical frame). Quality steps down until a file is under its limit. Every preview is the same 4:5 shape.

Tighter pictures (round 1): most games draw for a fixed camera, so the script enlarges the game's canvas with a CSS transform before recording (`zoomOn`; the canvases have two pixels per CSS pixel, so they stay sharp) and cuts the picture from the middle of the play. Lantern runs in a 480 px wide window so its loop is a true 480x600. For Haul the practice coach's caption is hidden (one element's `visibility`), because it covers the bottom of the board; nothing else in any game is hidden or changed. A game's `ready` test holds the recording until play has started (Sky Kitchen: an item is falling and the first-time hint is gone).

Round 2 changes to the method: per-game frame rate, length, wait, trim and quality; up to three takes, each checked against a `verify` test (Ant Promotion: an eat happened; Sky Kitchen: a guest was served; Crumbwar: at least two colonies on screen), and the take that passes is kept; a steady frame clock (each frame shown for 1/fps). Crumbwar: the capture fetches the live `client.js` through a Playwright route and removes the one call that draws name tags (`g.fillText(l.text, l.x, l.y);`); the run fails if that text is not found exactly once, and the service worker is blocked so the patched file is the one used. Visitors' copies are unchanged. Sky Kitchen chops through the game's own `window.kitchenAim()` hook.

What each scripted player does: Lantern steers the boat with the sim's own centre line; Ant Promotion pushes the stick toward weaker animals and picks a promotion; Sky Kitchen holds the tray under the falling thing the recipe needs and chops; Cinderhill skips the guide and sends two forage trails; Haul plays Practice and moves the slider; Crumbwar walks to the nearest crumb, else to the middle, and carries back; Exile presses Enter, walks and swings.

Bytes on 2026-11-29 after round 2 (still and loop also in `previews/sizes.json`; Lantern, Ant Promotion, Sky Kitchen and Crumbwar recaptured, the other three from 2026-11-28):

| Game | Still 640 | Still 320 | Still 200 | Loop | Loop size | Loop |
| --- | --- | --- | --- | --- | --- | --- |
| lantern | 10,300 (960: 16,900) | 3,394 | 1,682 | 363,236 | 480x600 | 20 fps, 4.0 s: weaves bank to bank |
| ant-promotion | 8,802 | 3,532 | 1,948 | 145,786 | 384x480 | 10 fps, 5.1 s: an eat ("+3") at about 0.6 s |
| kitchen | 15,936 | 6,222 | 3,514 | 321,950 | 384x480 | 10 fps, 6.7 s: a banana lands, is chopped and plated, guest 3 shows a heart and three stars |
| cinderhill | 31,984 | 11,190 | 5,976 | 228,796 | 384x480 | 2026-11-28 |
| haul | 20,120 | 6,922 | 3,518 | 387,196 | 328x410 | 2026-11-28 |
| crumbwar | 8,170 | 4,072 | 2,704 | 172,738 | 312x390 | 10 fps, 5.1 s: blue, green and yellow ants, no name tags |
| exile | 8,846 | 3,246 | 1,788 | 223,534 | 480x600 | 2026-11-28 |

Round 2 shortfalls: Lantern is 20 fps, not 24 (24 fps fit under 400,000 bytes only at quality 30, which blocked); Sky Kitchen's loop is 6.7 s, over the 4 to 6 s line, so the serve fits, its order ticket is mostly out of the picture, and the guest is cut at the right edge by the game's own camera; in Crumbwar about one second shows the other colony only at the edge and a white fragment sits top right in the last two frames. The loops were checked by the capture's own `verify` tests and the stills on the page were looked at; the loop frames were not looked at frame by frame in this round.

Every still and five frames of every loop were looked at as contact sheets after the last capture: no black frame, no menu, no tutorial hint. Known weak points (round 1; Crumbwar's names, Sky Kitchen's guest and Ant Promotion's eat were fixed in round 2): Crumbwar draws bot names inside its canvas, so they are in the picture (smaller than before, not gone); the Sky Kitchen picture shows the bottom of the order ticket and has no guest (guests are on another screen); Ant Promotion shows the player among weaker animals, not the moment of eating; Exile shows a swing in the forest, not a building; the Haul and Crumbwar loops are 328 and 312 px wide. The 320 px stills of this round were made from the 640 px files; the next capture makes them from the screenshot.

### The page

- Header: the title, one line saying what the site is, and the language button. Under it the "Main games" heading with the filter and the switch that stops the moving pictures.
- Loading: the first still is preloaded by a small inline script in `index.html` that reads the stored look (`stage` read as `trailer`) and writes the `<link rel="preload">` with the same `srcset` and `sizes` the first card will have (the check compares them in every look); under `?who=` it preloads nothing, because another card may come first. Stills are `<img>` with width, height and three sizes in `srcset` (four for the lead and Trailer, with the 960 px file), lazy except the first. A loop is fetched only for the one card that is playing: the card with keyboard focus after 200 ms; under the pointer after 200 ms; else the first card at least half on screen, or on a touch screen the one nearest the middle after 400 ms. Pointer and touch waits count only from when the page has stopped scrolling for 300 ms, so a slow scroll fetches nothing (the check scrolls 60 px every 250 ms and allows at most one loop). Loops are fetched with `fetch` and an `AbortController` into a blob URL: a loop on its way for a card that stops being the pick is cancelled, and the blob URL is revoked when the loop is removed. The List look below 700 px plays no loops. Leaving the tab stops the loop. `prefers-reduced-motion`, `prefers-reduced-data`, Save-Data and the switch mean no loop is ever fetched; where the device asks, the switch is `aria-disabled` (still in the Tab order), shows as dimmed, and its name says why ("Motion: Previews are still: your device asks for less motion or less data"). A still or loop that fails to load is removed (the card falls back to the game's initial). The language and motion buttons are `hidden` in the HTML and shown by the script, so without the script there is no empty button.
- Players: each MAIN entry in `../experiments/catalog.js` has an optional fourth item `{ players: [...] }` with the small games' words: `solo`, `same-phone`, `friend-link`, `online`. Checked in each game's code or live menu: Lantern has all four (Duet is two thumbs on one phone; Race is an open room or a room code); Ant Promotion, Sky Kitchen and Exile are solo; Cinderhill is solo and with a friend by link; Haul is practice, a friend by link, or a rival found online; Crumbwar is online (bots fill the room; an invite link was not verified). Every card says who plays in one quiet line, one piece per way the catalog lists: "Solo · 2 on one phone · Friends by link · Online"; in Turkish Exile adds "Yalnızca İngilizce" (Haul and Crumbwar have Turkish). Lantern's ways include Pass the Flame (a relay by link, a Lantern mode since PR 507). The filter has four buttons: All, Solo (`solo`), With a friend (`same-phone` or `friend-link`), Online (`online`); a button no game matches is left out. It is kept in the address (`?who=`), so a reload, Play and Back return to it; it is not stored. Under With a friend a line links to the small games and names up to three two-player ones from the small catalog's `players`. A filtered grid is centred.
- One fact per game at most, and only where it sets the game apart: 52 animals, Cook and serve, Real-time strategy, Best on a computer (Exile; shown in every look), 45-second duel, Many-player room. Lantern is marked "Start here" with the reason.
- (Superseded later on 2026-11-29: `look` is `trailer` or `list`, and the List switch sits beside Motion.) Settings (`../kit/settings.js`, slug `all`): `look` = `wall` (default), `trailer`, `list` (a stored `stage`, the look before Trailer, is rewritten to `trailer` on load); `previews` = `moving` (default), `still`. Keys `all:set:look` and `all:set:previews`. They are local only: the lab does not accept the slug `all` (not in LAB_PROTOTYPES), so nothing is recorded and the page shows no recording notice. The page draws its own buttons for them (the look at the foot of the page, labelled "Page look"; the previews switch above the pictures, with the word "Motion") so that a press changes the buttons in place.
- (Superseded later on 2026-11-29: two looks, Trailer and List.) The three looks. Wall: every game as a picture card; with all games showing the first is the lead (on a phone a 4:3 picture with the name over it, from 700 px a row with the picture, the reason, the line and Play); under a filter the cards are equal. Below 360 px the cards are rows. From 700 px the lead's 4:5 picture sits over a blurred copy of itself (one copy, no repeat, stretched sideways, so there are no seams). Trailer: one game at a time, the picture full-bleed (cover, up to 960 px wide, with a per-game focus point), name, line, who plays and Play over it; dots for every game, back and next buttons from 700 px, arrow keys and a sideways swipe. After a game's loop has played about five seconds the next one comes in; pointer hover or focus holds it, a manual change stops it for good, and with stills only nothing turns by itself. List: rows with a small picture and the full line, two columns from 1000 px; with an odd number of games the first spans both columns (Lantern under All).
- (Superseded later on 2026-11-29: Wall deleted, Trailer is the default.) Why Wall was the default: all seven games are on the page with their pictures and each is one tap away. Trailer shows one game at a time. List is the calmest, but its pictures are small, which wastes the previews.
- More to play: Small games (count from `SMALL`, a strip of up to twelve of the games' own drawings from `../small/art.js`, fetched when the card is near the screen), Experiments (count of `EXPERIMENTS` plus `TRIALS`; hidden when both are empty, and `/experiments/` then says nothing is waiting and links to the small games and the main games), Story games (marked as leaving the site).
- Turkish: page words are in `hub.js`. A game's English line comes from the catalog; its Turkish line is in `FACTS` in `hub.js` and have to be changed by hand when the catalog line changes. The language button rewrites `?lang=` in the address, and in Turkish the cards carry `?lang=tr` into the games. Exile has no Turkish and its card says "Yalnızca İngilizce". No Turkish speaker has read these.
- Without the script: `index.html` holds a plain list of the seven games (the check compares it with MAIN) and real addresses on the three other cards.

### Numbers (2026-11-28, before round 2: Stage, not Trailer; not measured again after round 2)

First load, bytes: `index.html` 3,334, `hub.css` 16,651, `hub.js` 23,832; page, style and scripts with the catalogs and kit 62,647; one loop (Lantern) 250,358.

| Size | Look | Requests | Total with motion | Total with less motion |
| --- | --- | --- | --- | --- |
| 390x844 | wall | 16 | 346,101 | 95,743 |
| 390x844 | stage | 17 | 381,976 | 131,618 |
| 390x844 | list | 15 | 95,743 | 95,743 |
| 1280x720 | wall | 18 | 374,646 | 124,288 |
| 1280x720 | stage | 19 | 389,346 | 138,988 |
| 1280x720 | list | 17 | 372,230 | 121,872 |

The larger totals include `small/art.js` (35,875) when the Small games card is near the first screen. A phone with three device pixels per CSS pixel takes the 640 px stills (104,592 for all seven) where this measurement took smaller ones. Layout shift (Chromium, the four sizes in each look): 0.000 in Wall and List, at most 0.004 in Stage.

Checked in a real browser, round 2 (2026-11-29): `phone.mjs experiments` passes on WebKit (iPhone 13) and Chromium (Pixel 7); with the stage-to-trailer line removed it fails ("a stored "stage" opens the Trailer look"). Screenshots at 320x568, 390x844 and 1280x720 in each look, English and Turkish, with less motion, were looked at. Round 1: `phone.mjs experiments` passed on WebKit and Chromium (2026-11-28). Screenshots in each look at 320x568, 390x844, 768x1024 and 1280x720 in English with motion were read after the round 1 changes, and Stage at 844x390; in Turkish with less motion the 320 Wall, 320 Stage, 390 List and 1280 List. No console errors. `node --test scripts/*.test.mjs`: four tests fail only because this clone has no `games/` folder.

Not verified: no person has used the page; no real phone; the third round-1 reviewer's Slow 4G timing was not re-measured after the preload was added; "Start here: the quickest to learn" and the facts rest on what the games showed during capture, not on a documented source.

### Tried and dropped

- A screenshot per frame (PNG or JPEG): 3 to 5 frames a second when the machine was busy. The screencast replaced it.
- Loops scaled up from 390 to 480 px wide: bigger files, no more detail.
- Touch-stick input for Crumbwar: Playwright's pointer is a mouse there, and the game follows a mouse relative to the middle of the screen.
- A different shape per game: uniform 4:5 keeps the grid steady and the code small.
- Stage with the strip under the stage: the strip fell off the first screen.
- Stage (one game large and a strip of buttons for the others), round 1: replaced by Trailer on the lead's round 2 ruling. Its known costs were two taps for six of the seven games and seven Tab stops before the stage.
- Single player / Multiplayer filter, round 1: replaced by Solo / With a friend / Online on the lead's round 2 ruling.
- Trailer with the 4:5 picture centred over a blur at 1280: not full-bleed. Cover with a per-game focus replaced it.
- A blurred lead backdrop repeated sideways: visible bands where the copies met.
- A still chosen by frame number, and a still taken as the loop ends: the fade from still to loop jumped.
- The kit's settings panel for the look and previews: at the time a press redrew the panel and dropped the keyboard focus (fixed in the kit since; the page keeps its own buttons because they sit in two places).
- A five-button filter (one per way of playing): clipped at 320 px and more than a visitor needs.
- Who-plays as filled chips, and two or three fact chips per card: they looked like pressed filter buttons and repeated the line.
- Wall with a 2x2 lead card in a five-column grid: the lead's name and Play fell below the first screen at 1280x720, and a filtered grid had holes.
- Numbers 01 to 07 in the List look: they implied a ranking.
- Cinderhill zoom with the mouse wheel: no visible change in a headless run. The canvas transform replaced it.
- `page.addStyleTag` on `/haul/` and `/crumbwar/`: refused by those routes' content security policy; an element's own style is allowed.
- Sky Kitchen recording that waited for the second guest: it stalled on the pay tutorial.
- Crumbwar enlarged 1.7 times: the player alone on brown ground with large bot names. 1.3 times with a 312 px cut shows several ants and the crumbs.
- The List look narrowed to 840 px by a class on `body`: the header moved when the script set it (layout shift 0.09). Two columns at full width replaced it.
- A `noscript` paragraph for the no-script case: it did nothing when the script was blocked or failed, so the list is now in the page itself.

### Review rounds

**Second-model review (Codex, gpt-6.2-sol, read-only; lens: performance and accessibility of an image-heavy landing page, and anything that breaks at 320 px). Twelve findings.**

1. Wall: the lead's name is below the first screen at 320. Fixed: 4:3 lead picture with the name over it (checked by the 320 px case in the check).
2. Filter buttons clipped at 320. Fixed: three buttons, one row, no counts below 360 px (checked in English and Turkish).
3. Settings do nothing when storage is blocked. Fixed in the kit by the lead (PR 505).
4. The motion control is buried and shows the wrong state when the device forces stills. Fixed: one switch above the pictures that shows the real state and is disabled when forced.
5. Look and Previews presses drop the keyboard focus. Fixed: buttons updated in place (checked).
6. Loops fetched too early and for cards barely on screen. Fixed: half the picture on screen, the still loaded, and a wait of 200 ms (pointer or focus) or 700 ms (scrolling). Left: a card focused while off screen starts its loop.
7. A failed script removes all navigation. Fixed: plain list and real addresses in the page.
8. Small pictures download the full still. Fixed: 200, 320 and 640 px files in `srcset`.
9. "Online" label unclear and Duet not surfaced. Replaced by the Single player / Multiplayer filter and the who-plays line. Left: no direct link to a mode.
10. Stage strip names cut and the tab order long. Names fixed (88 px picks, two lines). Left: the strip is seven tab stops before the stage.
11. The Turkish Exile line lost the "best on a computer" warning. Fixed, and the badge shows in every look.
12. The check missed the narrow failures. Fixed: the check now has a 320 px case in both languages, focus, the switch, the fallback list, the preload and the language address.

**Round 1, reviewer 1 (cold first impression), twelve items ruled "do" by the lead.**

1. Lead card's name and Play below the first screen at 1280x720, loop soft. Done: the lead is a row with name and Play at about y 300 and 460; Lantern's loop is a true 480x600 shown at about 264x330.
2. Header says nothing about the site. Done: one line in English and Turkish; Lantern marked "Start here · the quickest to learn: one thumb steers the boat".
3. Look switch out of the header. Done: at the foot of the page. Deviation: the previews switch is not beside it; it stays above the pictures, because a control that stops motion should come before the motion (second-model finding 4).
4. Four ant games look alike. Done: Cinderhill and Crumbwar recaptured closer; each card's fact says what sets it apart. Not done: bot names are still in the Crumbwar picture (drawn by the game inside its canvas).
5. Filter reduced to All / Single player / Multiplayer. Done.
6. "More" copy. Done: "More to play", "12 short games, a few minutes each.", "N unfinished ideas you can try." (hidden at zero), story games marked as leaving the site.
7. Lines clamped mid-thought; Exile's badge hidden. Done: a short line per game for the small cards (in `hub.js`, the catalog lines are unchanged), no clamp; the badge is in every look.
8. Too many chips. Done: who-plays line plus at most one fact.
9. Stage on a phone. Done: name and Play over the bottom of the picture, picture `max(240px, 50vh)`.
10. Focus lost after switching look. Done (checked).
11. Sky Kitchen recaptured after the first-time hint. Done.
12. List numbers. Removed.

**Round 1, reviewer 2 (visual design), items A to I.**

- A. Assets. Done: all seven recaptured closer (see Previews). Deviations: the still is taken just before the loop starts, not cut from loop frame 0; Lantern's loop is 480x600, not 768x960 and not a video; Ant Promotion is not at the moment of eating; Sky Kitchen has no guest bubble; Exile is not near a structure; Crumbwar bot names remain.
- B. Hero. Phone: done (4:3, name over the picture, a second row of games on the first screen at 390x844, the name on the first screen at 320x568). Desktop: a row card (picture left over a blurred copy, words and Play right) instead of words over a wide picture, because the pictures are 4:5.
- C. Holes in a filtered grid. Done: under a filter there is no lead and the tracks auto-fill.
- D. Who-plays must not look like a pressed filter. Done: a small figure and text, at the card's foot.
- E. Short line per game. Done, English and Turkish.
- F. Stage from 700 px. Done: picture panel 62% wide over a blurred copy, height `min(52vh, 400px)`, Play at about y 660 at 1280x720; strip centred, two-line names. Stage is judged finished at the four sizes and at 844x390.
- G. Wide screens. Done: Wall caps at 1360 px from 1500 px. List: two columns from 1000 px instead of a sticky preview pane.
- H. More section. Done: the drawings are whole tiles in one row; Experiments and Story are compact cards beside it, without pictures.
- I. Pressed state, 19 px names, single column under 360 px. Done.

**Round 1, reviewer 3 (bugs, phone, speed, access), eleven items.**

1. A failed import leaves a blank page with dead links. Done (list and addresses in `index.html`; the lower sections show after four seconds at the latest).
2. `?lang=tr` overrides a later English choice. Done: the language button rewrites the address; cards carry `?lang=tr` (checked).
3. "English only" on Haul, Crumbwar and Exile. Done for Exile only. Haul and Crumbwar do have Turkish: both live pages loaded with `?lang=tr` on 2026-11-28 showed `lang="tr"` and Turkish menus, and their word lists have a `tr` block.
4. Scrolling a phone downloads many loops. Done: 700 ms as the pick before a loop is asked for; no loops in List below 700 px. Not done: aborting a loop already in flight.
5. Preload the first image. Done, with a check.
6. Focus rings clipped in the scrollers. Done for the strip (8 px padding); the filter no longer scrolls.
7. Strip names cut. Done.
8. `sizes` without `srcset`. Done: 200, 320 and 640 px.
9. Stage on a phone held sideways. Done: below 500 px high the strip is names only, the header is smaller, and the stage counts as on screen at a third.
10. Loop or still that fails. Done: removed, with the initial as the fallback.
11. Settings group name. The look group has `role="group"` and a name.

Rulings from the lead after round 1: the kit fix (PR 505) is merged and the page's own in-memory copy of the settings was removed.

**Round 2 rulings from the lead, and what was done.**

1. Blur seams behind the lead. Done: one stretched, unrepeated, blurred copy (see The page).
2. Previews. Done: Ant Promotion eats, Sky Kitchen lands food and serves a guest, Crumbwar shows three colonies without name tags (capture-only route patch), Lantern 20 fps with steering. Shortfalls under Previews.
3. Who-plays lines accurate; "English only" only on Exile. Done, checked.
4. Filter All / Solo / With a friend / Online, one row at 320 and 390 in both languages, pressed style, centred filtered grid, link to the small games, `?who=` kept. Done, checked.
5. Phone lead has a visible Play. Done, checked on the first screen.
6. "Page look" label; the motion switch has a word. Done.
7. Trailer replaces Stage; `stage` maps to `trailer`; Wall stays default; Lantern spans both columns in List. Done, checked (List spans only when the count is odd).
8. Subtitle and Turkish filter wrap. Done; at 320 px the title is 28 px so "Bütün oyunlar" and the language button share a row (checked).
9. Pass the Flame in Lantern's line (English from main, Turkish "Alevi Devret" from `../lantern/words.js`); Lantern is With a friend; empty TRIALS and EXPERIMENTS headings hidden on `/experiments/`; the root's Experiments card is hidden while both lists are empty (the page itself still answers and says so). Done, checked.

Technical findings (a) to (h): (a) filter buttons `min-width: 44px`, checked at 320 and 390; (b) the preload is written by an inline script with the look's `sizes`; (c) `#lang` and `#motion` are `hidden` until the script fills them; (d) loop waits count from scroll rest and fetches are aborted; (e) the lead link's text starts with the name, "Start here" moved by CSS `order`; (f) a 960 px Lantern still for the lead and Trailer; (g) forced stills use `aria-disabled` with the reason in the name; (h) the check's filter values were `single`/`multi`; it now reads the page's four values from the catalog, and both engines pass.

**Round 2 second-model review (Codex, gpt-6.2-sol, read-only, after the round 2 commit; lens: phone, keyboard and loop bugs).** Fixed: a focused card scrolled off screen kept playing (now it plays only while on screen); the Trailer's fetch of the next loop is aborted on a manual turn, hold or redraw; an old Trailer timer could turn after Motion was switched off and on (the timer is now tied to the loop element); a loop that arrives but does not decode is removed and its blob URL revoked; a swipe could cancel a later Enter (the flag now clears after 500 ms); Trailer dots were 41 px at 320 (the row widens into the gutter below 360 px; checked); the game lists have `role="list"` for Safari; with no experiments the check still asks every root link for a 200. Not fixed, left for a later round: on a phone the Motion switch sits above the filter but comes after it in Tab order; Safari before 17.2 ignores `imagesizes` on a preload, so in List it fetches the 640 px still; `/experiments/` without its script shows empty headings instead of the empty-state text; the experiments-page count assertion expects "Opened 1 of 1" where the page says "All 1 opened" (from main, not reached while the lists are empty).

**Round 3 (2026-11-29): the eight review findings fixed (see the round 3 pass lines and Decisions).** Checked: `phone.mjs experiments` on Chromium and WebKit; a fixed 5.2 s timer fails "the Trailer does not turn before the loop ends", and turning off the reuse of the loop fetched ahead fails "fetched once". Screenshots at 320x568, 390x844, 1280x720 and 1280x800 in each look, English and Turkish, both engines. Second-model review (Codex, gpt-6.2-sol, read-only; lens: Trailer timing and loop fetching, layout at 320 to 1280 px). Fixed: a failed fetch ahead left the next game on its still for good (now tried once more); a loop stopped while its bytes were read could still be added; the fetch ahead was not cancelled on Motion off or a hidden tab; releasing a hold could wait a whole extra loop; a filter overwrote the remembered Trailer game. Left: at 320x568 the Trailer's dots are below the first screen (the picture keeps 232 px and the words go under it); the preload skips every filtered address even where the first card is Lantern; the active dot stops the turns although it shows the same game; Motion can be switched in the phone List, which plays no loops.

---

# Lab experiments log

> 2026-11-28: the `/lab/` address was retired. This file moved here from `experiments/lab/NOTES.md`. The last four lab pages are at `/flame-a/`, `/flame-b/`, `/cinderhill-battle/` and `/cinderhill-tournament/`; links below to `flame-a/NOTES.md` and the like now mean `../flame-a/NOTES.md`. Older entries keep the addresses they had when written.

Wildcard experiments on the two focus games, Lantern and Ant Promotion. Each experiment is a static directory `experiments/lab/<name>/`, served at `/lab/<name>/`, and tests one idea the main lines would not try. Nothing here changes `experiments/lantern/` or `experiments/ant-promotion/`.

Rules for this directory:

- An experiment imports the main game's `sim.js` or `art.js` by relative path when it only changes the look, so graduating it is a small change. An experiment that changes rules keeps its own copy of the rules.
- Each experiment gets one row below: what was tried, what the checks showed, and a verdict (graduate, keep testing, or drop).
- At most one question per experiment goes to the tester's notes page.

| Date | Experiment | Idea tested | Checked | Verdict |
| --- | --- | --- | --- | --- |
| 2026-11-22 | `lantern-3d` | Lantern drawn in 3D (WebGL2) on the unchanged `../../lantern/sim.js`: point light, shaded water, modelled boat, reeds, reflections | WebKit iPhone 13 profile and desktop Chromium: steering identical to 2D (drag ratio and re-anchor measured), pause, end card, dawn, no-WebGL2 message, no script errors. Rocks ahead draw about 20% smaller than in 2D. Not checked: a real phone (frame rate, heat, sound) | Keep testing. Candidates for the 2D game now: pickup reflections on the water, lit reeds, the dawn flood, the shield glow |
| 2026-11-22 | `ant-wilds` | Animals hunt animals 2 or more levels weaker, prey flee, a kill leaves leftovers worth 1 bar point, eaters are busy for 3 s, weak animals herd | `node bots.mjs`: contact rule equal to the main game on all 6,050 pairs, deterministic, prey never runs out, careful bot reaches level 15/15/18 (main 14/15/18), reckless 11/11/12 (main 6/8/9). A chase or eater is on screen about 40% of the time. WebKit iPhone 13 profile: chase, kill, leftovers, scavenge, death, promotion, no script errors. Not checked: sound, a real phone, whether a person finds it more fun | Keep testing. First piece to graduate: animals that chase and flee from each other, with the dashed red hunt line. Leftovers need a bigger reward first |
| 2026-11-22 | `ant-nemesis` | The animal that kills you becomes a named rival with one of four temperaments (ambusher, stalker, brute, coward) that change how it moves. It talks in speech bubbles, is saved, gains 10 power and a mark on each repeat kill, and can be eaten for a bonus. Names and lines come from a built-in table at once and from a language model (`workers/lab-ai`, `POST /lab-api/persona`) when it answers | `node bots.mjs`: contact rule identical to the main game; with no rival the sim matches the main game tick for tick; temperaments differ in measured behaviour (still while unalerted: ambusher 76%, others 20 to 26%); careful bot climbs as in the main game; the rival was eaten in 10 of 10 runs, median 4.4 min. WebKit iPhone 13 profile with the endpoint failing and with it mocked: rise, meet, escape, repeat kill, reload, eat, trophy line, no script errors. Not checked: a person playing, a long session, model text beyond about 30 live calls | Keep testing. To graduate first: the rival with the built-in table, its edge arrow and name tag, and eating it as the payoff. The model adds variety, not the core |
| 2026-11-22 | `ant-nest` | The Warren's idea in an ant nest: the player draws where to dig on a cross-section, the ants decide when to dig, haul, eat and rest, and say why they refuse. One pressure: rain at 95 s floods the lowest tunnels; a round is 2 minutes | `node bots.mjs`, 20 seeds: no marks 0, straight shaft 74, sump with a raised room 202, in that order on 20 of 20 seeds; deterministic; no ant walks through soil or idles beside open work for more than 1.4 s. WebKit iPhone 13 profile: draw, erase, room, dig, rain, result, play again, no script errors. Not checked: a full round in real time, sound, a real phone, a person | Keep testing as a home base between runs, not as a mode: in the main game you are a body, here you are a planner. Known weakness: one pressure with fixed water, so one layout solves it |
| 2026-11-24 | `thankful` | Not from either focus game: a one-minute gratitude page. Three thanks a day (twelve picture buttons, typing optional) become lights in a field that grows; three looks (`?look=sky`, `lamps`, `garden`); `?demo=40` shows a grown one | `node bots.mjs`: places never move or stack over 400 days, three a day at most, broken saves load empty, demo never writes. `check.mjs` on WebKit iPhone 13 and Chromium Pixel 7 profiles: three taps fill the day, a fourth is refused, reload keeps it, a light shows its date, each look draws, no script errors, no outside requests. Not checked: a real phone, sound, a real second day, whether a person returns | Keep testing. The owner picked the garden look (2026-11-24); it is the default, with a flower per kind of thanks |

## Follow-ups

- 2026-11-23, `lantern-3d`: the main Lantern rules gained abilities (boost, slow water, size, magnet, flare) after this page was written, and the page took them without drawing them. Fixed: each ability is a coloured glow with a reflection, the boat model follows the size ability, the percentage and dawn use the rules' own `progress`, and each pickup has its sound and line. Checked on main `cc1113e3` in WebKit with the iPhone 13 profile: all five drawn, all five picked up, no script errors. The tower mode and the looks shop of the main page are not in the 3D page.
- 2026-11-23: the three lab bots (`ant-wilds`, `ant-nemesis`, `ant-nest`) and the 12 `workers/lab-ai` tests pass on main `cc1113e3`, after the Ant Promotion changes of PRs 51 and 59. The numbers in the table above were measured before those PRs.
- Rule for look-only experiments: they import the main game's rules, so a rules change can outrun them. Re-run the browser check for `lantern-3d` after every Lantern rules merge.
- 2026-11-24, outcomes of batch one, from the tester's answers (notes #83 to #86) and the main games:
  - `lantern-3d`: graduated. The tester asked to switch between 2D and 3D (and for a first-person view, notes #158 and #159); the Lantern thread is adding the views to the main game.
  - `ant-nemesis`: graduated. The tester said yes to keeping the rival; it is in Ant Promotion. This page stays as the first version.
  - `ant-wilds`: graduated, with a lesson. Animals hunting animals is in Ant Promotion as the Wild rules. The tester's answer here was that it did not work: at level 1 nothing near the player is 2 levels above anything else, so no hunt is on screen in the first minute. The main game has since made hunters try harder (its note #106). A rule the player cannot see in the first minute reads as a bug.
  - `ant-nest`: parked. The tester did not notice the ants choosing for themselves, which is the idea under test. Adam doubted the fit. Not graduated; the page stays. It keeps its own in-world first-time hint (a finger dragging down the soil at the entrance) instead of the kit's `path` hint, because it shows the exact place to drag.

| Date | Experiment | Idea tested | Checked | Verdict |
| --- | --- | --- | --- | --- |
| 2026-11-24 | `lantern-song` | Music made in code that follows the river (`music.js`, Web Audio only, about 70 lines): eighth notes at 72 beats a minute scheduled on the audio clock; a pad, a plucked melody seeded per night that gets busier towards dawn, a low heartbeat with danger (waterfall, fading flame), a thin high note when the flame is nearly out; D minor at night, D major past 86% of the way. Ember pickups play notes of the chord in play. The page is `lantern-3d`'s page with the score added | WebKit (iPhone 13 profile) and Chromium (Pixel 7 profile): no script errors, the score's clock runs in play, stops on pause, goes on after. Loudness measured through an analyser in Chromium: peak 0.13 calm, 0.23 with full danger, 0.16 at dawn, fades to silence when no run is in play; no clipping. Not checked: by ear, on a real phone, next to the game's other sounds | Keep testing. To graduate: `import { music } from '../lab/lantern-song/music.js'`, build it in the kit sound setup, call `start(seed)` per night and `set({ on, progress, danger, light })` per frame. Needs a listen by a person first, and a Music switch next to Sound |
| 2026-11-24 | `lantern-voice` | Steering by humming. Main Lantern rules unchanged. `pitch.js` is YIN pitch detection on the microphone (local only); a 6 s calibration stores the player's low and high note; pitch maps on a log scale across the river; silence holds the line. An aim assist (`steer.js`, strength 0.8) pulls the target into the nearest stretch that stays clear for 1 s. Touch works as a fallback and when the microphone is refused. | Pitch test: all waves 110 to 660 Hz within 0.44 semitones at 10 dB SNR, no pitch on noise. Bots, night 1, 30 seeds, singer with 150 ms lag, jitter and dropped frames: dawn 63% with assist, 43% without (finger bot 90%); with a 5 semitone range 63% against 3%. Chromium with a fake microphone file: boat follows a glide across the whole river. Not tried with a real voice or phone; the assist pulls on a third of frames, so how much the player steers is open. | Open. Needs a person humming at a phone before any verdict. `pitch.js` is reusable for any voice-driven idea. |
| 2026-11-24 | `lantern-duet` | One player, two boats (two-character co-op genre). Own small sim: left half of the screen steers the left boat, right half the right. A rope of light joins them (at most 45% of the river's usual width). The rope collects embers it sweeps over; a rock passing between the boats snags it and costs a heart after 0.5 s unless both boats get to one side. The rope and rock show a warning 0.9 s before a snag. Patterns: ember lines and arcs, lone rock, side rock, rock pair to thread, narrow reaches. Nights 1 to 3. Built in two passes; the second fixed the view and added variety and the warning. | Bots, 30 seeds a night: the policy that spreads and gathers reaches dawn 30 of 30 on all three nights; always together 0, 0 and 4 of 30; always wide 0. So the rule forces a real choice. Both phone profiles: both banks and boats on screen at 102 sampled positions, two-thumb touch spreads the boats, pause, end card, saves. Not checked: a person with two thumbs (bots have perfect reflexes), sound by ear. Known: an idle player loses in about 10 s; a loss at 0% is saved as a best. | Open. The most game-like of batch three; could become its own game if two thumbs feel good. |
| 2026-11-24 | `lantern-rhythm` | Rhythm game on the river. Own trimmed sim: constant speed so one beat is 0.775 river units (72 bpm on night 1, up 3.5% a night, 26 bars); rocks sit on beats in 3 lanes from a seeded pattern book of 4-beat bars; embers sit on off-beats along the safe line. The score (`music.js`, copied from lantern-song and rebuilt) is driven from the boat's position: rocks play kick, click or snare, each ember plays its melody note, a streak adds harmony, a hit strips the layers for 2 bars. The river waits for the audio clock at start and after a pause. End card: percent of the melody played, best streak. | Bots: safe line never needs over 61% of the steering limit (6,500 bars, nights 1 to 5); ember-line bot reaches dawn 30 of 30 with 100% of the melody; dodge-only bot 30 of 30 and plays about 60% by chance; all rocks and embers on the grid. Browser timing (scheduled note time against beat position, within 30 ms, across a pause): WebKit 5 of 5 runs, Chromium 4 of 5; one Chromium run had the first note after resume 85 ms early, cause not found. Not heard on a real phone; the low drums may be below what a phone speaker plays. Weak points: the ember line is a perfect guide and the score range is narrow (60% by chance). | Open. The idea to carry on is the melody made of embers; it could join `lantern-song` in the main game as an option. |
| 2026-11-24 | `ant-hide` | Line of sight (stealth). Own copy of the Ant sim: 53 rocks block movement and sight, 53 grass patches hide an animal from outside unless the viewer is close; grass slows by 20%. Sight wedges are ray cast against rocks and drawn as the clipped polygon. A hunter that loses sight goes to the last seen place, sweeps for 3 s, gives up, rests 1 s. Prey is blind to you the same way, so ambush works. Opening always has a rock, grass and a slow beetle close by. Eye icon when seen, ? while searching, "It lost you" tip. | Bots, 10 seeds, 10 simulated minutes: hider bot dies 24 times against 49 for the careful bot; 61 escapes by cover; both reach level 14 or more; nobody stuck on a rock for over 0.5 s; parity with the main sim for 8,400 ticks with cover off. Both phone profiles load and play. One check was changed after the build (per-seed escapes to mean escapes; see `IMPLEMENTATION.md`). Balance was tuned on the same seeds it is measured on. No person has played it. | Open. Strong candidate to move into Ant Promotion as a meadow feature if the tester likes hiding. |

## Round of 2026-11-24 (second batch)

Built by agent builders from one brief each. The "Checked" column reports the builder's own runs. The lab's independent reruns were narrower than an earlier version of this line claimed: bots and `--mutate` for `boat-b` and `wild2-face-shift`; `--mutate` only for `ant-draft`, `ant-draft-b` and `ant-creatures`; `check.mjs` only for `lantern-spark` and `wild-pour`; screenshots looked at for all. Reruns of `check.mjs` from clean main are recorded in the third-batch section below. No person and no real phone yet.

| Date | Experiment | Idea tested | Checked | Verdict |
| --- | --- | --- | --- | --- |
| 2026-11-24 | `lantern-fp` | Lantern from the bow in WebGL2 on the unchanged `../../lantern/sim.js`; tap or hold the left or right half to steer (tester notes #158, #159) | Bots: a tap policy reaches dawn on night 1 in 43 of 200 runs against 38 of 200 for the 2D drag policy; replay deterministic; reversed controls fail the bots. Phone check: a full night by taps, pause, save, opt-in board, no-WebGL2 message | Keep testing; the tester asked for it, so the question goes to the tester |
| 2026-11-24 | `lantern-race` | Up to 8 boats race the same river live; rooms by 4-letter code; bot ghosts when alone or offline. Server: `/lab-api/room/lantern-race/<code>` in `workers/lab-ai` (a relay, nothing stored) | Bots 9 of 9; two pages raced each other through a mock of the server on both profiles; offline falls back to bots | Keep testing; needs two real people |
| 2026-11-24 | `ant-swarm` | A real pheromone simulation (lay, follow, evaporate, diffuse) with 300 to 1500 ants; the player paints scent. Scent drawn as glowing ink | Bots: trails form, a painted trail raises deliveries, 8 of 8 levels by a scripted painter, deterministic. Phone check holds 16.7 ms frames at 600 ants and lowers the count when frames slow. Known gap: the clumsy bot's success is flat across levels 3 to 5 | Keep testing; strongest look of the batch |
| 2026-11-24 | `ant-quests` | Four meadow residents give tasks, keep friendship across runs and change the world per heart. Lines come from a built-in table, replaced by `/lab-api/quest` (model-written, enumerated inputs only, same daily cap as the rival) when it answers | Bots: 40 of 40 careful wins, every task kind completable. Phone check with the endpoint timing out and with it returning markup (shown as text) | Keep testing; live model text not yet read by a person |
| 2026-11-24 | `lantern-spark` | Lantern with no lantern (a second, independent take on the idea of `lantern-echo`): a spark from a tin lights the river for a moment; stars reflect only on open water, fireflies sit over safe water, water noise pans towards rocks. A layer over the unchanged `../../lantern/sim.js` | Bots (150 seeds): sparking every 3 s reaches dawn 100% on night 1, every 6 s 36%, every 12 s 7%; two mutation runs fail. Phone check with a second-finger spark. Known gaps: a no-spark bot still reaches dawn 87% on night 1, the tin barely limits a steady player, the clumsy bot falls from 93% to 35% between nights 2 and 3 | Keep testing; needs tuning before a person plays |
| 2026-11-24 | `ant-creatures` | Procedural animation for all 55 species on the unchanged `../../ant-promotion/sim.js`: spine, two-bone leg IK with alternating gait, verlet tails and antennae, a zoo to poke and lead them | Bots: 0 NaN over 55 species x 10,000 steps, gait alternates in 100% of 65,019 step waves, four mutation runs fail. Phone check: 40 animals at 2 to 3 ms page work per frame. Known gaps: some species look alike (dog, lynx, cat), the careful bot does not finish every level | Keep testing; a candidate for the main game's art |
| 2026-11-24 | `ant-draft`, `ant-draft-b` | One brief, two independent builders, so the owner can compare: 8 waves, a pick of one of three stacking promotion cards after each wave, a thumb rally point. Build A defends a queen on a mound with 12 cards; build B defends the whole bottom edge with 10 cards | A: careful bot wins 93.3%, clumsy 10.0%, idle 0%, careful with cards off 0%; mutation fails. B: careful 99%, clumsy 45%, idle 0%; mutation fails; a full 8-wave run by pointer in the phone check | Keep testing; the owner picks a build |
| 2026-11-24 | `boat-b` | A second build of Paper Boat (`/boat/`) from the same idea, six streets | Careful bots 1,440 of 1,440; mutation fails 17 assertions; an 18 of 18 star journey in the phone check | Keep testing; compare with `/boat/` |
| 2026-11-24 | `wild2-face-shift` | Wildcard: drag a rubber face until its expression matches a portrait; a camera payoff | 1,600 seeded bot runs; mutation fails; both phone profiles | Keep testing; the bet is that it is funny, which only a person can say |
| 2026-11-24 | `wild-pour` | Wildcard: the liquid is the game. About 80 particles in a jug; slide to tip, or tip the real phone (motion sensor, asked on Play); fill a glass to a line | Builder's bots: a lookahead planner wins at least 5 of 6 on each of 8 levels, clumsy 0.52 on levels 1 to 3 and 0.25 on 6 to 8; mutation fails. Phone check by touch on both profiles. Known gaps: level 6 wins only 2 of 6 on fresh seeds; the tilt-sensor path cannot be tested in Playwright | Keep testing; needs a real phone for the tilt |

| 2026-11-24 | `lantern-echo` | Steering by echo: the screen is nearly black; a ring leaves the boat every second (or on a second-finger tap) and lights each rock, ember and ability it passes for 0.9 s, with a stereo-panned tone per kind; a parking-sensor tick warns of a collision course. Rules are the main game's, imported | `node bots.mjs` (200 rivers, night 1): a bot that knows only what pings have lit reaches dawn on 96%, a bot that sees everything on 90%. The first tuning (ping every 1.6 s) gave 5%: glow shorter than the period fails sharply. Browser checks pass in WebKit (iPhone 13 profile) and Chromium (Pixel 7 profile). Not checked: sound by ear, a real phone, nights after 1 | Keep testing. Weakness: to be fair with sound off, things are lit about 90% of the time, so the eyes are rarely blind; the idea is strongest as a sound-first mode. Needs a person with headphones |
| 2026-11-24 | `lantern-ripples` | Simulated water: a 2D height field (two-buffer wave equation, WebGL2 float textures, CPU fallback) scrolling with the boat; wake, pickups, rain and hits make rings; banks and rocks reflect; the lantern lights the water from its normals. Rocks and pickups are the main game's drawing on top, so they read the same | WebKit (iPhone 13 profile) and Chromium (Pixel 7 profile), GPU and CPU paths: no script errors, play, steer, pause, death and restart, rain, night 20, no-WebGL2 message. Script time 0.2 to 0.4 ms a frame on a desktop; no phone measured | Keep testing as a look. Weakness: waves travel slower than the boat, so reflections show beside and behind it, not ahead; the visible gain is the wake, the glints and the splashes. Could graduate as a water layer under the 2D view if a phone holds 60 frames a second |
| 2026-11-24 | `ant-evolve` | The meadow evolves against the player: each animal has six bounded traits (speed, sight, cone, persistence, caution, herd pull); new animals are bred from the hunters that chased best and the prey that survived near the player; the gene pool is saved across runs; a mercy rule pulls it back after 2 deaths in 60 s. A "Meadow" readout on the cards, marks on extreme animals and a line about the killer make it visible | `node bots.mjs` (5 seeds x 30 min a bot): deterministic; with evolution off it matches the main game for 14,400 ticks; traits stay in bounds; careful bot: 28 deaths on, 36 off, median top level 14 on, 13 off; hunters' pool moved 0.94 from neutral under selection against 0.25 with random parents. Reckless bot: mercy fired 62 times and held the pool at neutral. WebKit (iPhone 13 profile): play, death card, pool kept after reload, reset | Keep testing, low odds. Selection is weak: the link between a trait and fitness is about 0.1, so one session moves the pool about as much as chance does, and the first session reads "as at the start". The same lesson as `ant-wilds`: what the player cannot see in the first minute reads as a bug. A stronger form would breed between runs from a whole run's record |
- 2026-11-24: `lantern-song` broke on the live site within the hour: it imported the 3D renderer from `lab/lantern-3d/render.js`, and the Lantern views change moved that file to `lantern/view3d.js`. Fixed by importing from the new place. A lab page must not import from another lab page; import from the main game or the kit only.

## Round of 2026-11-24 (third batch)

Two new pages and a tuning pass on the second batch, by Codex builders. For this batch the lab reran `bots.mjs` and `--mutate` for every page named here, and `check.mjs` (both phone profiles) where the row says so. No person and no real phone yet.

| Date | Experiment | Idea tested | Checked | Verdict |
| --- | --- | --- | --- | --- |
| 2026-11-24 | `night-bells` | A rhythm game with no music track: three pendulum bells of different lengths drift in and out of phase; tap each near the top of its swing. Eight levels and an endless mode | Lab rerun: bots pass (careful finishes levels in 12 to 19 s, idle fades), mutation fails, `check.mjs` passes | Keep testing; whether the beat reads without words is for a person |
| 2026-11-24 | `night-lamp-keeper` | Route drawing as care: draw a path through lamps so neighbours walk home lit; wind blows lamps out; ten evenings and a daily one. Looks: `?look=amber`, `?look=rose` | Lab rerun: bots pass (10 of 10 careful), mutation fails, `check.mjs` passes | Keep testing; difficulty is unmeasured by people |
| 2026-11-24 | `lantern-spark` (retune) | Sparks made necessary: a no-spark bot now reaches dawn on night 1 in about 31% of runs (was 85%) | Lab rerun: bots, mutation, `check.mjs` pass | Keep testing |
| 2026-11-24 | `wild-pour` (retune) | Level 6 eased (planner 5 of 6, was 2 of 6), a smooth liquid surface, a daily pour | Lab rerun: bots and mutation pass. Builder: levels 5 to 8 still win only 12 to 16 of 21 on fresh seeds | Keep testing; late levels still uneven |
| 2026-11-24 | `ant-draft`, `ant-draft-b`, `ant-creatures`, `boat-b`, `wild2-face-shift` (review fixes) | A reviewer played each page and fixed pointer ownership, lost pointer capture, pause and retry resets and stale transitions. The reviewer prefers build A of Ant Draft: the queen, soldiers and rally marker read more clearly | See the check results recorded in the pull request | Keep testing |

| 2026-11-24 | `night-channels` | Water as the game: cell-based conserved flow down a height field; dig channels so seedbeds stay wet and flower; rocks, sand, a digging budget; 10 gardens and a daily | Builder: 10 of 10 gardens, 5,000 of 5,000 daily gardens solvable, water-loss mutation fails. Lab rerun results are in the pull request | Keep testing |
| 2026-11-24 | `night-flock` | Sheepdog with a real flocking simulation (12 to 60 sheep); a stray brought home scores more than 99 ordinary arrivals; 10 evenings and endless | Builder: 49 of 49 campaign runs, reversed herding force sends 0 of 12 home. Lab rerun results are in the pull request | Keep testing; the bet is the feel of the flock |
| 2026-11-24 | `night-podwire` | Wildcard: a plucked string as a wave simulation; an off-centre pluck sends the strongest rebound to the far side; six levels | Builder: 192 of 192 seeded runs; removing wave momentum fails the bots. Lab rerun results are in the pull request | Keep testing |
| 2026-11-24 | `lantern-race` (client) | Client follows the new room rules: ready list, countdown, racers only, watchers join the next round; `check.mjs` waits are bounded (it hung for an hour on main before) | Builder: check passes both profiles in 135 s | Keep testing with two real phones |
| 2026-11-24 | `night-bells`, `night-lamp-keeper` (review fixes) | A reviewer played both to the end on both profiles and fixed landscape clipping, hit targets, rerouting, progress saves and the relight cue | Builder: all checks pass | Keep testing |

| 2026-11-24 | `night-kite` | A kite as a rigid body on a string in a seeded wind field with gusts and thermals; the thumb is the hand on the line; 10 flights and an endless evening | Builder: 100 of 100 campaign runs; reversed tether tension fails the bots. Lab rerun results are in the pull request | Keep testing |
| 2026-11-24 | `night-loaves` | Dough as a soft body: knead, rise, bake in a heat field, hand loaves to neighbours; sharing the last loaf scores 10 against 5 for selling it; 8 mornings and endless | Builder: 55 bot runs pass; constant-heat mutation fails. Lab rerun results are in the pull request | Keep testing; the bet is that the dough feels like dough |
| 2026-11-24 | `night-splitlight` | Wildcard: dispersion. White light splits into colours through glass; six levels | Builder: 294 of 294 seeded runs; removing dispersion fails the bots. Lab rerun results are in the pull request | Keep testing |
| 2026-11-24 | `lantern-tide` | Lantern with readable currents: fast water saves flame near rocks, eddies behind rocks relight. Rules imported from the main game | Builder: a current-reading bot reaches dawn in 22 of 48 runs against 9 of 48 for plain drag; tide off matches the main game for 63,679 ticks | Keep testing |
| 2026-11-24 | `night-channels`, `night-flock`, `night-podwire` (review fixes) | A reviewer played all three to the end on both profiles and fixed rotation, landscape layout, save and accidental-input faults | Builder: 10 of 10, 10 of 10 and 6 of 6 levels on both profiles | Keep testing |

| 2026-11-24 | `night-flock-2` | The deeper Night Flock (a copy; the first stays for comparison): three dog commands by gesture (run, lie down, outrun), bridge, lane, bog, second gate, mist and wind, 20 evenings on three farms and a daily | Builder: 99 of 99 campaign runs; a no-outrun bot clears 0 of 30 outrun fields and a never-lie-down bot 0 of 30 hold fields. Lab rerun results are in the pull request | Promoted to `/flock/` (2026-11-24); `/lab/night-flock-2/` redirects there. Whether a person plays twenty minutes is still the question |
| 2026-11-24 | `night-vine` | Growth as the game: a vine grows towards a lamp the thumb moves (phototropism, branching, shading); prune with a flick; 10 beds and an endless arbour | Builder: 240 of 240 campaign runs; skipping pruning wilts the flowers in 72 of 72 trials. Lab rerun results are in the pull request | Promoted to `/vine/` (2026-11-24); `/lab/night-vine/` redirects there |
| 2026-11-24 | `night-rubbing` | Wildcard (Carbon Cabinet): rubbing. Stroke direction decides which edges of a fossil plate catch pigment; six plates | Builder: 48 of 48 seeded runs; disabling directional transfer fails the bots. Lab rerun results are in the pull request | Keep testing |
| 2026-11-24 | `night-sand` | Granular sand as the game: a 120 by 160 cellular sand bed; dig, hold sand with a board, fill an hourglass, sieve two colours, bury a seed; 10 beds and a rake garden | Builder stopped at its usage limit after its checks passed; lab reran bots (pass) and the mutation (fails as it should). Lab rerun results are in the pull request | Keep testing |
| 2026-11-24 | `night-saltplate` | Wildcard (Saltplate): salt on a vibrating plate settles on the nodal lines; slide a tuner to match an engraved pattern; six plates | Builder: 72 of 72 seeded campaign trials; removing the force towards the pattern fails the bots. Lab rerun results are in the pull request | Keep testing |
| 2026-11-24 | `night-kite`, `night-loaves`, `night-splitlight`, `lantern-tide` (review fixes) | A reviewer played all four on both profiles and fixed clipped or small controls, landscape layout, misleading cues, paused redraws and a save at dawn; Lantern Tide's finale seed replaced (15 of 20 jitter trials clear, was 7 of 20) | Builder: all checks pass | Keep testing |

- 2026-11-24: Codex was upgraded on the build machine while builders ran, and three builders stopped with a missing helper binary. Rerunning them worked. Do not upgrade Codex mid-run.

## Round of 2026-11-24 (ideas scan)

Languages (same day): `pitch`, `pisti` and `ring` play in English and Turkish through `kit/i18n.js` (each has a `words.js`, a switch on the menu and pause card, and Turkish checks in its `check.mjs`). The Turkish was written by an AI and has not been read by a native speaker.

From `docs/ideas/shortlist-2026-11-24.md`, a scan of forums and the web for game ideas and old games to revive. Each page was built by one builder from one brief; the lab reran its `bots.mjs`, its `--mutate` run and its `check.mjs` and looked at the screenshots. No person and no real phone yet.

| Date | Experiment | Idea tested | Checked | Verdict |
| --- | --- | --- | --- | --- |
| 2026-11-24 | `pitch` | A traditional pencil game (paper soccer) brought back almost unchanged: the rules are old, the work is teaching without words (legal points pulse, a spring marks a bounce), a bot at three strengths, a daily "score in one turn" position, and the finished sheet as a picture to share | Bots: 2,000 random games against a rules oracle with its own geometry, Medium beat Easy 200 of 200, Hard beat Medium 200 of 200, 60 daily positions solved and distinct; the mutation run fails. Phone check: WebKit iPhone 13, Chromium Pixel 7, 360x640, 390x844. Known gaps: the bot levels are far apart; most dailies have a 3-line answer and may be easy | Keep testing; needs a person. Play a friend by link added the same day (PR 191): the server keeps the move list, so a dropped player gets the game back; two real browsers played on the live site |
| 2026-11-24 | `ring` | The gesture is the verb: drag a thread, close a loop, catch what is inside. One-colour rings score n squared, mixed rings score nothing and startle; the thread burns from the tail; moths snap it; eight levels that end at dawn; a daily meadow and a picture | Bots (40 seeds): a careful planner fills all 8 levels in 37 of 40 runs, a small-ring spammer in 0 of 40, idle in 0; mixed rings never score; deterministic; the mutation run fails 2 checks. Phone check on WebKit iPhone 13, Chromium Pixel 7, 360x640, 390x844. Known gaps: the careful bot is a planner, so level 1 may be hard for a person (the spammer never fills it); frame rate on a phone not measured; a scored daily run was not played to its end in the check | Keep testing; needs a thumb. The bet is the feel of closing a ring |
| 2026-11-24 | `pisti` | A traditional card game (Pişti, rules from pagat.com) with one change of ours: Today's deal gives every player the same shuffled pack against the same bot, and the bot's replies do not depend on unseen cards, so results compare play and not luck. One tap a turn, a hand in about two minutes, a match to 51, two players on one phone with a cover between turns | Bots: 5,000 hands against the rules, Medium over Easy by 4.44 points a hand (se 0.38), Hard over Medium by 1.45 (se 0.36), 60 distinct daily deals; the mutation run fails. Phone check: WebKit iPhone 13, Chromium Pixel 7, 360x640; the page's score equals a Node replay of the same plays. Known gaps: Hard is only a little stronger than Medium (Medium was simplified to make the gap); the level falling after two losses is not reached by a check; the daily result is kept on the device only | Keep testing; needs a person who knows the game and one who does not. Play a friend by link added the same day (PR 196): one hand per table game, Deal again by both votes, never feeding a shared board (both pages know the seed) |

## Lab cleanup (owner, 2026-11-24)

The owner went through the lab and decided each page that came from a live game. A page that leaves the lab has its old address sent on by `labMoved` in `worker-settings.mjs` (a 302 from the site Worker, query kept). Rows above describe pages as they were; the folders named below are no longer in `experiments/lab/`.

| Page | Decision | Where it is now |
| --- | --- | --- |
| `lantern-3d`, `lantern-fp`, `lantern-song` | Already in Lantern (3D and first-person views, music) | Folder removed (`lantern-3d`, `lantern-song` were stubs) or in `archive/lab/` (`lantern-fp`) |
| `ant-nemesis`, `ant-wilds` | Already in Ant Promotion (the rival, Wild rules) | `archive/lab/` |
| `night-flock-2`, `night-vine` | Already promoted to `/flock/` and `/vine/` | Stub folders removed |
| `lantern-echo`, `lantern-voice` | Rejected | `archive/lab/`. Echo left Lantern's "More modes" card |
| `ant-swarm`, `ant-draft`, `ant-draft-b`, `ant-quests` | Rejected | `archive/lab/` |
| `boat-b` | Rejected | `archive/lab/` |
| `night-flock`, `ant-nest` | Retired by the lab (older duplicate of Night Flock; parked). The owner did not name these two | `archive/lab/` |
| `ant-evolve` | Accepted after the lab proposed retiring it. Owner: "I like the idea of ant evolve, it can make things interesting for long time players." Fold into Ant Promotion as evolution a returning player can see: kept per player and built up over many runs | Stays here until the fold lands |
| `ant-creatures` | Accepted: fold into Ant Promotion as a look | Stays here until the fold lands |
| `lantern-spark`, `lantern-race`, `lantern-duet` | Accepted: modes inside Lantern, not links | Stay here until each fold lands |
| `lantern-tide` | Accepted "but improve" | Stays until the fold lands |
| `lantern-rhythm` | Accepted: the ember melody joins Lantern's music; the page then leaves | Stays until the fold lands |
| `lantern-ripples` | Accepted "but improve it and only into 3d version" | Stays until the fold lands |
| `ant-hide` | Accepted "but less prevalent": sparse rocks and grass in the main meadow (the lab's reading) | Stays until the fold lands |
| Lantern's `music.js` | Accepted: move to the kit for Night Flock, Night Vine, Paper Boat, Harvest Morning | |
| Friend play by link (`kit/room.js`, from `pitch` and `pisti`) | Accepted for Thumb Duel | `pitch` stays; `pisti` was rejected later |

Landed: `lantern-spark` is a mode inside Lantern (2026-11-24, branch `fold-lantern-spark`). It is chosen in Lantern's "Game mode" group or at `/lantern/?mode=spark`; its code is `experiments/lantern/modes/`. The page is in `archive/lab/lantern-spark/`; its old address needs `'lantern-spark': '/lantern/?mode=spark'` in `labMoved`.

Landed: `lantern-tide` is a mode inside Lantern (2026-11-24, branch `fold-lantern-tide`), rebuilt as five stages with one new idea each (the lab page's five weak points and the before and after numbers are in `experiments/lantern/NOTES.md`, "Tide is a mode inside Lantern"). It is chosen in Lantern's "Game mode" group or at `/lantern/?mode=tide`. The page is in `archive/lab/lantern-tide/`; its old address needs `'lantern-tide': '/lantern/?mode=tide'` in `labMoved`.

Landed: `lantern-duet` is a mode inside Lantern (2026-11-24, branch `fold-lantern-duet`), its rules unchanged (`modes/duet-sim.js` is a copy of its `sim.js`). It is chosen in Lantern's "Game mode" group or at `/lantern/?mode=duet`. The page is in `archive/lab/lantern-duet/`; its old address needs `'lantern-duet': '/lantern/?mode=duet'` in `labMoved`.

Landed: `lantern-race` is a mode inside Lantern (2026-11-24, branch `fold-lantern-race`), its rules and room unchanged (`modes/race-sim.js` is its `sim.js` with one import path changed; the room is still `/lab-api/room/lantern-race/<code>`). It is chosen in Lantern's "Game mode" group or at `/lantern/?mode=race`. The page is in `archive/lab/lantern-race/`; its old address needs `'lantern-race': '/lantern/?mode=race'` in `labMoved`.

2026-11-24, landed: Lantern's score moved to the kit as `experiments/kit/music.js` (presets `lantern`, `river`, `bell`, `flute`; recipe in the kit README); Lantern's `music.js` is now a thin preset over it and sounds as before. The melody made of embers from `lantern-rhythm` is in Lantern: each ember plays the next note of the night's tune on the next sixteenth inside the chord, a streak adds harmony, a blow thins the music for two bars, and the end card says how much of the melody was played. `lantern-rhythm` is in `archive/lab/`.

`ant-hide` landed (2026-11-24): a few rocks and patches of tall grass in Ant Promotion's meadow from level 4 (`ant-promotion/cover.js`, checks in `ant-promotion/cover-bots.mjs`), about 11 rocks and 13 patches in a world where the lab page had 53 of each. Rocks block sight and movement in every look; creeping in grass hides you; the first rock is taught by a hunter whose drawn sight stops at it. The page is in `archive/lab/ant-hide/`.

`ant-creatures` landed (2026-11-24): its rig and drawing are Ant Promotion's fifth look, Living (`/ant-promotion/?look=4`, on the Look button), with the rig checks in `ant-promotion/rig-bots.mjs`. The page is in `archive/lab/ant-creatures/`; the zoo was not carried over.
`lantern-ripples` landed (2026-11-24, branch `fold-lantern-ripples`): improved water in Lantern's 3D and first-person views only (`experiments/lantern/ripples.js`, `ripples-gl.js`; notes in `experiments/lantern/NOTES.md`, "3D ripples"). The 2D view is unchanged. The page is in `archive/lab/lantern-ripples/`; its old address needs `'lantern-ripples': '/lantern/'` in `labMoved`.

`ant-evolve` landed (2026-11-24, branch `fold-ant-evolve`): Ant Promotion's meadow learns from how one player plays, between runs, and keeps it on the device (`ant-promotion/meadow.js`, key `ant-promotion:meadow`). Six bounded traits per species (looks into grass, chases longer or gives up sooner, cuts you off, shakes off skills; prey grows wary but fat and slow, or bold); nothing changes for the first 6 runs; a card says what the meadow learned, a field guide on the menu shows each species then and now, and evolved animals are tinted and carry coloured dots by their number. Checks in `ant-promotion/evolve-bots.mjs`. The in-session gene pool and the mercy rule were not carried over. The page is in `archive/lab/ant-evolve/`; its old address needs `'ant-evolve': '/ant-promotion/'` in `labMoved`.

Owner's decision on the small pages (2026-11-24, after playing them): "Good but improve: Thankful Garden, Paper pitch, channels, ring, sand needs a lot of improvements, bells, podwire good but improve/extend, pour but improve sim and it's too difficult right now, face shift but improve as it needs more variety and gameplay, saltplate but improve and extend, splitlight. Reject: pisti, keeper, kite, loaves. We should collect small games into 1-2 URLs, maybe split by single/multi player, or open to other ideas."

| Page | Decision | State |
|---|---|---|
| `thankful`, `pitch`, `night-channels`, `ring`, `night-bells`, `night-splitlight` | Keep and improve | Improved in place at `/lab/<name>/` |
| `night-sand` | Keep; "needs a lot of improvements" | Improved in place |
| `night-podwire`, `night-saltplate` | Keep; improve and extend | Improved in place |
| `wild-pour` | Keep; "improve sim and it's too difficult right now" | Improved in place |
| `wild2-face-shift` | Keep; "needs more variety and gameplay" | Improved in place |
| `pisti`, `night-lamp-keeper`, `night-kite`, `night-loaves` | Rejected | `archive/lab/`; old addresses go to `/lab/` |
| `night-rubbing` | Keep for now, though it's too basic (owner, 2026-11-25). Deepened on branch `deepen-carbon-cabinet`: twelve plates, stick length, glaze, grit, stars against par, a daily plate, share, Turkish; the old sweep files none of plates 7 to 12, a careful rubber files all of them | Stays at `/small/night-rubbing/` |
| Home for the small games | The owner picked hub C "Three tonight" with B's swipe deck (2026-11-25) | Built at `/small/` (`experiments/small/`) |
| Lab index | The owner asked for the index to stop listing folded, archived and in-game pages (2026-11-25) | Done: `/lab/` has one card, to the small games home |
| The twelve kept small games | The owner asked to collect the small games under one address and clear the lab (2026-11-25) | Moved to `/small/<name>/` (`experiments/small/<name>/`); each game's `NOTES.md` moved with it. Old `/lab/<name>/` addresses are 302s in `labMoved`, query kept |

The kept pages do not move to a top-level address or into `kit/games.json` until the owner picks a home for the small games (variants at `/lab/hub-a/`, `hub-b/`, `hub-c/` are being built for that pick), so no address changes twice.

Update, 2026-11-24: the owner picked C with B's deck. The home is `/small/` (`experiments/small/`); the drafts are in `archive/lab/hub-a`, `hub-b`, `hub-c`. The games stay at `/lab/<name>/` for now: `experiments/small/catalog.js` is the one list of their addresses, so a move is one line per game there. A page that gains Turkish sets `tr: true` on its entry in that file (it was `lab/hub-a/hub.js`). Their recording names stay equal to the folder names through any move.

Moved, 2026-11-25 (branch `small-games-move`): `thankful`, `pitch`, `ring`, `night-bells`, `night-channels`, `night-podwire`, `night-rubbing`, `night-saltplate`, `night-sand`, `night-splitlight`, `wild-pour` and `wild2-face-shift` now live in `experiments/small/<name>/` and are served at `/small/<name>/`. Their `NOTES.md` files moved with them (`experiments/small/<name>/NOTES.md`); the history in those files still names the `/lab/<name>/` addresses of the time. Storage keys did not change and the origin is the same, so saves carry over. Recording names stay the folder names (`lab('<name>')`), so `LAB_PROTOTYPES` needed no change. The old addresses (and anything under them) answer with a 302 to the new page address, query kept (`labMoved` in `worker-settings.mjs`). `experiments/lab/` now holds only `index.html` and this file. Changed on purpose: the tester notes button names a page by the first part of its address, so a note from a small game is now tagged `small` (before: `lab`), the same tag as the home itself; Carbon Cabinet's check now expects `game=small`. Thankful Garden's "Back to the lab" link now goes to `/small/` and says "Back to the small games" ("Küçük oyunlara dön"). The Night Channels, Podwire and Carbon Cabinet checks had the old address in their own path rules; those now name `/small/<name>/`.

Play records: the lab accepted no records from any lab page up to this date (no lab page name was in human-framework `LAB_PROTOTYPES`, so every send was refused). Corrected 2026-11-25: the earlier line here said five pages import `kit/lab.js`. All twelve lab pages import it (`thankful`, `pitch`, `ring`, `night-bells`, `night-channels`, `night-podwire`, `night-rubbing`, `night-saltplate`, `night-sand`, `night-splitlight`, `wild-pour`, `wild2-face-shift`), and so does the home at `/small/` (as `small`). On 2026-11-25 all thirteen names are in `LAB_PROTOTYPES` on human-framework's default branch (`apps/site/src/lab/games.ts`, read through GitHub); whether that is deployed, so that the server now stores their records, was not checked. The site Worker's request log shows two real phones opening lab pages on 2026-11-24. Opens are the only evidence of play for these pages.

Play records, checked 2026-11-25 after the move: a run started at `/small/night-sand/` on the live site, marked as an agent run, sent one record and the lab answered 200. The record name is still the bare folder name (`night-sand`), so the move did not change it. The other eleven games were not driven far enough to send; they use the same call.

### Closed 2026-11-25: what was checked live, and what a person still has to judge

Checked by an agent on the live site: every lab address in `labMoved` answers 302 with the query kept; the twelve games at `/small/<name>/` and the home open with no page errors (Chromium, Pixel 7 profile); a card on the home opens its game with no redirect hop and the game links back to `/small/`; Lantern's four modes, `?view=3d`, Ant Promotion's Living look, the four games with the kit music and Thumb Duel open with no page errors.

Nobody has judged any of this by ear, eye or thumb, and no native reader has read the Turkish. The list:

- Sound: Lantern's ember melody; the kit music in Night Flock, Night Vine, Paper Boat and Harvest Morning; Night Bells' voice and tunes; Splitlight's chord; Pour, Saltplate and Podwire; Race's countdown on a real iPhone.
- Real phones: frame time, heat and share sheets everywhere; Lantern's ripples (readable or not, and the step down to no ripples when a frame averages over 25 ms); Night Bells' end card in WebKit (10 to 17 ms a frame); Paper Pitch's picture export in WebKit.
- Two people: a Race between two real devices; Duet with two thumbs; Thumb Duel's lag on two phones (a stalled host is unresolved).
- Lead's calls the owner has not confirmed: Race banks its embers in full and Duet banks half; ripples are on in both 3D views; evolution waits 6 runs and its reset sits in the field guide; `night-flock` and `ant-nest` were archived.
- Difficulty and feel: Spark night 6 and its third star; Tide stage 5 (the careful bot clears 62%); whether Ant Promotion's evolution is noticeable (bots score 0.99 to 1.11 of plain, inside noise) and whether the spots read; the six restored hiding skills and the sparse cover (deaths per 100 chases 30.1 to 24.2); Night Bells nights 9 to 24; Splitlight plates with one control (13 of 18 yield to a sweep); Paper Pitch's top two bot levels (bots win 0%); Firefly Ring's "sleep" and "call" and its easier daily; Night Sand, Pour, Face Shift, Thankful, Channels and Saltplate as the owner asked for them.
- Open with the owner: keep or reject Carbon Cabinet (`night-rubbing`, English only).
- Left over: `workers/feedback` is deployed by hand and was not redeployed, so staff reply links and note tags do not yet know `/small/<name>/`.


## 2026-11-24: Ant Draft, bigger explosions (tester t1, note #237)

The note answers #232 (what should come next in Ant Draft): bigger explosions. They were built the same day (the blast reaches further with each level, with a fireball, a shockwave, smoke and a deeper sound; bots and phone check passed) before the cleanup above moved Ant Draft to `archive/lab/`. Archived code is not polished, so this is not merged. The signed commit is 20ef0ea2 on the branch `ant-draft-blast`. Left as a proposal: apply it if Ant Draft comes back.

## 2026-11-25: `cinderhill-tournament`

| Date | Experiment | Idea tested | Checked | Verdict |
| --- | --- | --- | --- | --- |
| 2026-11-25 | `cinderhill-tournament` | Cinderhill border tournament (spec 6.7) as a toy: two colonies display in a ring capped at 30 a side; tired ants crouch, fresh ones stand tall; the player paces with Send wave, Hold and Rotate against three rule-based neighbours; 90 s; ants die only when a side breaks | `node bots.mjs 300`: careful 60 beats all-in 120 in 82% (13% lost, 4% drawn); all-in 60 v all-in 120 wins 1%; no side bias; claims fail as they should when freshness or the cap is removed. `node --test`: 11 pass. Phone check on WebKit and Chromium. Not checked: a real phone, a person, the Turkish, lab records (slug not yet in `LAB_PROTOTYPES`) | Keep testing. Details in `cinderhill-tournament/NOTES.md` |

## 2026-11-26

| Date | Experiment | Idea tested | Checked | Verdict |
| --- | --- | --- | --- | --- |
| 2026-11-26 | [Cinderhill battle toy](../cinderhill-battle/NOTES.md) | Head-on colony battle using trails, Alarm and Recall. Open ground admits swarm grapples. The rock gap admits two pairs and the tunnel admits one. Compare held Alarm with a persistent rally flag. | In 48 rounds per terrain, 20 majors lost all open fights against 60 minors and won 32 at the two-cell gap with 11 draws. Nine rules tests pass. The phone runner could not bind localhost in this workspace. | Open. Play both variants on a phone and pick which Alarm control to keep. |

## 2026-11-27

| Date | Experiment | Idea tested | Checked | Verdict |
| --- | --- | --- | --- | --- |
| 2026-11-27 | [Pass the Flame A](../flame-a/NOTES.md) | A relay flame carried one 60 s leg down a river and passed on as a link (fragment `#f=1~...`, up to eight names). Paper, Thermal and Storm looks; drop rule and retry rule are settings. Records under lab slug `flame-a`. | `node check.mjs`: link round trip, hostile links, 200/200 seeds finished by the ember policy, idle survival. `kit/check/phone.mjs lab/flame-a` on Chromium Pixel 7 and WebKit iPhone 13: seeded `flame:*` save survives, a finger steers, pause stops time, one audio context after the first tap, sound switch keeps its key. Made link opened in a second page in both engines. Not checked: a real phone, share sheet, audio by ear, live recording endpoint. | Open. Owner compares A and B on a phone. |
| 2026-11-27 | [Pass the Flame B](../flame-b/NOTES.md) | The same brief with the camera running back down the named lights, and the link in the query (`?flame=1.<chain>...`). Same three looks; drop rule is a setting. Records under lab slug `flame-b`. | `node check.mjs`: link round trip, 35+ hostile links, seeker 200/200, idle survival. `kit/check/phone.mjs lab/flame-b` on Chromium Pixel 7 and WebKit iPhone 13, including the first-time hint: seeded save survives, a finger steers, pause stops time, one audio context, sound switch. Made link opened in a second page in both engines. Not checked: a real phone, share sheet, audio by ear, live recording endpoint. | Open. Owner compares A and B on a phone. |

Both pages share the settings slug `flame` (keys `flame:set:*`) and the nickname key `flame:name`, so a setting changed in one shows in the other.

## Folded, 2026-11-29

The owner played the experiments and said: "Tiptoe museum is too elementary, and paper boat, too. Hold to breathe is too basic, too. I don't understand Good match." All four left the experiments page. Their code is in `archive/experiments/` (`nightshift`, `boat`, `breath`, `matchmaker`), and their addresses go to the all-games page through `pageMoved` in `worker-settings.mjs` (a 302 with the query kept). Their play records stay in the lab under the same slugs. The owner's other notes from the same message: Pass the Flame A and B become one game, and every other experiment moves to the small games after a polish pass.

## Site name (2026-12-01)

The root page's title and heading read only "Pick a game". The site now has a working name, kept in one constant:
`SITE_NAME` in `experiments/all/site.js` (en and tr). The root page shows it as a small wordmark above the heading and
in the tab title ("Pick a game · Pocket Picnic"). The heading stays "Pick a game". The owner's personal name is not used.

Method: four candidates from the builder and three from a second writer, judged blind (authorship hidden, order
shuffled) by an independent judge on fit for small cozy browser games, ease in English and Turkish, brand clash risk and
wordmark look. Scores out of 10:

| Name (en / tr) | From | Judge |
| --- | --- | --- |
| **Mini Mola / Mini Mola** | second writer | 8, winner: same in both languages; Turkish "mola" is a short break, which is what a phone game is |
| Lantern Nook / Fener Köşesi | second writer | 8, runner-up: warmest, natural Turkish, leans on the lantern game |
| Pocket Picnic / Cep Pikniği | second writer | 7, third: playful; the Turkish reads a little odd |
| Ember & Crumb / Kor ve Kırıntı | builder | 6: evocative, reads like a bakery; the ampersand is a weak wordmark |
| Lantern Table / Fener Masası | builder | 5: sounds like a restaurant |
| Little Lamp / Küçük Lamba | builder | 5: generic, nightlight product |
| Porchlight / Sundurma Işığı | builder | 3: a common brand name (judge, from memory); the Turkish is awkward |

**Owner pick (2026-12-02):** Pocket Picnic / Cep Pikniği replaces the judge's winner, because the owner finds it more inclusive.

No trademark search was made. To swap in a runner-up, change `SITE_NAME` and the root page's static `<title>`.

## Cards and strip (2026-12-04)

The owner: "The animations for these games aren't good. Keep games one line there, so the daily is also above the fold
on mobile. Populate details of other games, and reduce for lantern so the area below the animation within the game card
is similar between games."

- Previews: Body Defense and Intern to CEO have new loops (`previews/NOTES.md`).
- Strip: one row at every width, every pick still 44 px wide (the page check holds that). On a phone the row runs to
  the screen's edges; nine picks need 396 px, so under that width the row scrolls sideways and the page keeps the
  game showing in view. A swipe on the picture and the arrows (desktop) turn the games too.
- Today row: the Trailer's picture now gives up the Today row's height on phones as well (it did only from 700 px),
  down to a 232 px picture, and is measured again when the row fills in. Measured: at 390 by 844 the whole row is on the
  first screen (it ended 46 px under it before). At 390 by 664 (a phone browser with its bars showing) and 320 by 568
  the strip is the last thing on the first screen and the row starts right under it.
- Details: every game shows two facts and then who plays on a row of its own, so the words under every picture take
  the same room. Lantern lost its sentence ("the quickest to learn: one thumb steers the boat"); "Start here" is now its
  first fact. Second facts added by the lead: Quick runs (Ant Promotion), One thumb (Sky Kitchen), Ranked ladder (Haul),
  Campaign (Cinderhill), 3D adventure (Exile), Three modes (Crumbwar); Body Defense reads Tower defense and Story
  campaign, Intern to CEO reads Idle game and Seven chapters. The Turkish of the new facts has not been read by a
  native speaker.

### Short phone screens (2026-12-04, same day)

- Owner: "so the daily is also above the fold on mobile". After the one-row strip the full Today row was on the first
  screen only from about 841 px of height. A phone browser with its bars showing has about 660 px.
- From 650 to 840 px of height, under 700 px of width: the brand line, the intro sentence and the count's line step
  aside (the count stays for a screen reader), the top padding is 12 px, and the Today row is one 44 px line under the
  strip (today/strip.css). Measured: at 390 by 664 the row ends at 658 (English) and 662 (Turkish); 393 by 659, 412 by
  780 and 430 by 739 fit; at 360 by 650 the row's last 15 px are under the edge. Under 650 px nothing changes.
- Built by the thread's own agent, no separate builder. Two other forms were mocked and not built: the page as it
  was, and the Today row as one line above the card. This one was taken because it is the only one of the three that
  keeps the order the owner named (card, strip, daily). Held by a check in kit/check/pages.mjs (390 by 664).

## The page remembers this browser (2026-12-09, lab-72tc)

No account and no id: everything is read from this browser's storage and nothing is sent.

- **Continue row** (`#since` / `#cont`, hub.js `drawSince`, experiments/all/played.js). Up to four games this browser
  has played, most recent first, each a link to the game (with `?lang=tr` from the Turkish page). On a phone it is one
  row of 44 px pills under the title, scrolling sideways; from 700 px it sits beside the title and costs the Trailer no
  height. A first visit, blocked storage and unreadable saves get the page as before: `#since` is hidden.
- **Evidence and order.** `hub:results` (kit/home.js, has `at`), `hub:opened` (a time), and each main game's own save
  (no time, except Intern's). Games with a time in the last 14 days first, newest first; then games known only by a save, in catalog order; then
  older times (review, 2026-12-09: an old press must not hide a game played today from /today/ or a bookmark). Lantern's
  last daily gives it a day. A time ahead of the clock counts as now.
  Each reader names the writer's file and line in played.js. Lantern is only read (frozen for its playtest). Exile
  (Unity, IndexedDB), Haul and Crumbwar (another origin for now) are known only by a press on this page.
- **Keys.** `hub:opened` already existed: the small games' home writes `{ <slug>: 'YYYY-MM-DD' }` (small/marks.js).
  The root page adds to the same object and never rewrites other entries: the pressed game gets the time in ms (the
  small home reads only that an entry exists). `hub:seen` is `{ at, prev }` (ms): a load more than six hours after `at` moves `at` to
  `prev`. When NEWS (today/news.js) has entries newer than `prev`, one line names the newest, with "+N more".
- **Today link.** Under 700 px `#todayTop` reads "Dailies: 2 done →" once this browser has done a daily today,
  counted over every open daily (a count over the row's three chips read "0 of 3" after a fourth daily); otherwise
  it keeps "Today's dailies →". The words are short so the line stays one line at 320 px with a filter on, in both languages.
- **Visit streak** (owner, 2026-12-09: "Streaks are fine"; the 2026-11-30 rule had kept it out). `hub:streak` is
  `{ last, run }`: this phone's own date of the last visit and the days in a row. The next day adds one, the same day
  changes nothing, anything else starts again at 1. From the second day the Continue row's label has "N days in a
  row" under it, inside the row's height. No list of days, no best, no warning that it may end, no notification.
- **First screen.** In the phone band (650 to 840 px high) the Trailer's picture floor drops from 232 to 200 px while
  the row shows, so the Today row stays on the first screen (375 by 667: 204 px picture, Today row bottom 661). The
  news line, when shown, still pushes the Today row 34 px below there.
- Checks: scripts/root-return.test.mjs (Node) and `root return` in kit/check/pages.mjs (WebKit and Chromium). The new
  Turkish (Devam et, Yeni, Bugün: n oynandı) has not been read by a native speaker.

## Trials for Intern to CEO (2026-12-11)

The owner finished build 2.5.1 and called it a mediocre proof of concept: bland, too idle, too uninvolved in the later
stages, with gameplay, story and design all open. Four models designed the game blind from his words and a digest of
his play; two red-team reviews followed. Three directions were built as trial pages for him to pick from by playing,
about seven minutes each. `/intern/` and its save are untouched.

| Page | Direction | Built by | Build |
|---|---|---|---|
| `/intern-lamp/` | Lamplight: craft a lamp by hand, teach an apprentice who copies your hand, run a night city, a storm tests what you taught | Codex Astra | 0.3.0 |
| `/intern-water/` | Water Charter: set a sluice, certify its keeper on unseen inflows, plan a water network through shortages; no waiting | Codex Sol | 0.3.2 |
| `/intern-shadow/` | The Fox Ate the Moon: fly a shadow puppet, teach your flight, direct a whole show | Codex Astra | 0.3.2 |

Each page is English only (its strings are in `text.js`), records play under its own slug, saves under
`<slug>:run:v1`, and has its own `NOTES.md`, `check.mjs` and `bots.mjs`. First-time plays by agents in a browser
drove one to three fix rounds each; no person has played any of them. When the owner picks, the other two pages are
removed and the pick is built into `/intern/`.

## Story games in the main list, and the strip that slid (2026-12-15)

The owner, on three layouts shown side by side: "1 is what I want. But make things consistent, just like how Exile is a
main game, these are too, just with extra capabilities. Delete the Main games header entirely instead of switching it to
Story Games."

- **One list of fifteen.** The six story games are entries of `MAIN` in experiments/experiments/catalog.js, after the nine
  (the order of the nine stands), marked `story: true`. `STORY` there is a filter of `MAIN`. So /you/, the 404 page and
  the sitemap name them too. Their pages are built from games/<slug>/. The shelf and card layouts and `?stories=` are gone.
- **A tag, not a section.** What sets a story game apart is said on its card, as for any game: Story, and "People can say
  no". No heading stands over the games; the count ("6 of 15 games") took its place.
- **The small two-player games** under With a friend are one line of three links, where the strip's second row is under
  All. The owner liked the old sentence but "it's multi line and weird and pushes Today down".
- **The Today row does not move with the filter** on a phone at least 650 px high: the picture takes the height the rows
  under it leave (hub.js `fit`). The check `today stays` holds it: six phone sizes, both languages, every filter, with
  and without the Continue row.
- Fifteen picks cannot share one phone row (35 px each needs 525 px), so there are two rows under 700 px.
- **The slide.** `.dot.was .thumb` set `position: relative` on an absolute picture, so a played game's picture hung 3 to
  4 px out of the row (PR 1000). The check `games strip` holds it: eight widths, nothing and everything played.
- The story games have no link-preview tags yet (scripts/share-tags.test.mjs leaves them out until they do).

## 2026-12-23: 18 games

Two Advisors, Know Each Other and Thankful Garden joined the end of `MAIN`. `slugOf` in `experiments/catalog.js` gives a game's slug from its address, because Thankful Garden stays at `/small/thankful/`. The strip on a phone takes even rows (`--cols` in `hub.js`): 18 picks are three rows of six, each 44 px. The third row's height comes from the picture. The page still does not scroll from 360 by 660 up.
