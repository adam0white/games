# Thankful Sky

On the main page since 2026-12-23 (`MAIN` in `experiments/experiments/catalog.js`; it left Pocket, `LEFT` in `experiments/small/catalog.js`). Address and saves unchanged.

The lab's own idea: a short daily gratitude ritual, with no score or missed-day penalty.

Three looks use the same saved entries and the same places. Sky draws blue night and constellations. Lamps draws paper lanterns and amber reflections. Garden draws flowers sharing a stem. Sky is the default. The three dots select and remember a look.

Storage is `thankful:v1`: `{v:1,days:{'YYYY-MM-DD':[{k,t?}]},look,sound}`. Dates use local time. Each day accepts three entries. Optional words belong to `spark` and have at most 24 Unicode characters. Invalid saved values are discarded. The shared notes button fetches the page to identify its build when notes are enabled. No third-party dependencies are used. Demo mode generates earlier days in memory and never writes. Day override is for checks. Settings offers sound and a confirmed reset.

Every day that has a light gets a place in a field of five rows, counted from the first day, so a place never moves and the whole of the last few weeks shows at once (about 25 days on a phone; drag for older ones). A day's three lights sit round its place and are joined once the day is full. Missed days take no place and bring no prompt. When the third thanks is given the tray leaves and the field opens downward. Every seventh completed day adds a shooting star. Reduced motion removes drift, trails and the shooting star. `?demo=40` shows a grown sky without saving; `?day=YYYY-MM-DD` sets today for checks.

How it was built: Codex wrote the first version from a brief; the layout (it showed one day per screen, so a grown sky looked empty) and the three looks were then rewritten by the lab agent.

Checks: `node experiments/lab/thankful/bots.mjs`; `PLAYWRIGHT=<dir with playwright> SHOTS=<dir> node experiments/lab/thankful/check.mjs` (WebKit iPhone 13 and Chromium Pixel 7 profiles; both passed on 2026-11-24). Not verified: sound and feel on a real phone, a second real day (the day change was only checked with `?day=`), and whether a person comes back the next day. Not wired yet: lab recording (`kit/lab.js` needs the slug added in human-framework first).

Ideas not built: a soft reminder at a chosen hour, a yearly view, words of thanks from several traditions shown after the third light (needs the owner's choice of texts).

After three thanks, Keep a picture makes a PNG of the current look with the total thanks and days.
The shared notes button and phone checks cover this page.

## 2026-11-24, round two: the garden is the default

The owner picked the garden look and asked for more variation and polish. The garden is now the look a new visitor gets. A saved choice of sky or lamps still holds.

- Each kind of thanks grows its own flower (the lab's idea): bread is wheat, water a bluebell, home a tulip, family a daisy, friend a cosmos, health a rose, rain a snowdrop, rest a moonflower, work a lavender spike, tree a leafy sprig, light a sunflower, something else a star flower. A garden then shows what the days were made of.
- A day's three flowers share one root. They lean in a slow wind, a new one grows up from the ground, nearer rows are a little larger, and there is grass, three layers of hills, a low moon and fireflies.
- The page name and the done line follow the look: Thankful Garden, "Today is in your garden."
- Odd columns sit half a row lower, so the field reads less like a grid.
- "Keep a picture" appears when today is done. It draws a 1080 by 1350 picture and offers the phone's share sheet, or a download.
- The page is in the shared phone check (`kit/check/phone.mjs lab/thankful`) and carries the shared notes button.

Not checked: a real phone, sound, the share sheet itself (the check only confirms a picture is made), a real second day.

## Play recording (2026-11-24)

The page sends play records to the lab under the name `thankful` through `kit/lab.js` (the name is in human-framework `LAB_PROTOTYPES` once its pull request lands; until then every send is refused). The page has no start card, so the recording notice sits at the foot of the page where the thanks tray is, and the off switch is on the settings card (the notice says "pause menu"; this page's menu is the settings card). A run is one day's thanks: it starts with the first thank given in a visit and ends `won` with the third. Events: `thanks` (the kind and its number) and `daily-finished`. The words typed under "something else" are never sent, only the kind `spark`. Demo mode (`?demo=`) records nothing. Existing storage keys are unchanged.

`check.mjs` answers the lab address itself (no check reaches the real one), loads the page with `?labRunSource=agent`, and asserts: the notice is on the page before play, a played run sends one run record under `thankful` with its events record, and after the switch is turned off a further run sends nothing and the player id is removed. Not verified: delivery to the real lab (the Worker does not accept this name yet), a real phone.

## 2026-11-25, round three: daily flowers, a young garden drawn large, Turkish

The owner's words: "Good but improve". No complaint was named, so the targets came from playing it cold at 390x844 (WebKit iPhone 13 and Chromium Pixel 7 profiles, cleared save). Numbers are from a headless play script and the page's own `check.mjs`; screenshots were looked at, not kept in the repo.

The five weakest things, and what became of each:

1. **Day one looked empty.** The first three flowers sat at the right edge (centre x 332 of 390) in a field of grass, cluster radius 17 px, 25 px across; the kept picture of day one was a small plant in a corner. Now a young garden is drawn larger and in the middle, easing back to the full field from about four columns on: centre x 170, radius 36 px, 53 px across. On a short screen the zoom gives way to the room above the words (320x568 draws at 1x).
2. **The buttons taught nothing about the garden.** Twelve line icons; nothing said which flower a thanks would grow, and a tapped flower showed the icon again. Each button now shows the flower it grows today, and a tapped flower shows its picture, date, kind and the flower's name (e.g. "oats").
3. **Flowers behind the words.** In a grown garden (`?demo=60`) 7 flowers stood behind "Today is in your garden." and the picture button, and the fading tray slid over the recording notice. The garden now stops above the words, measured from the page each frame (0 behind), and the tray folds away in place.
4. **Nothing to come back for.** The finished day said one line, with a faint "Keep a picture" (contrast about 4.5:1, greyed further by opacity) and the same twelve flowers every day. Now the finished day says "Day N · M thanks · new flowers tomorrow", the button is solid (about 11:1), and the flowers change daily (below). The picture shows the garden, the page name, the date, the day count, and today's three flowers drawn large with their names (or the player's own words for "something else").
5. **Weak feedback.** Only giving thanks made a sound; the look button, settings, a tapped flower and the picture were silent and still. Now every action has a sound through `kit/audio.js` on the one audio context (each kind has its own note, so a day is a small chord) and a motion: buttons press and spring back, cards rise in, a tapped flower nods, a look change fades through, a drag that pans rustles. `check.mjs` counts notes for 14 actions; each makes at least one. Reduced motion turns the movements off; sound off turns the sounds off.

**More from the same rule: daily flowers.** Each kind of thanks now has three flowers, 36 in all (12 before). Which one grows depends only on the date, so it is the same for everyone that day, every kind shows all three in any three days in a row, and each day's buttons are a mix. Days before 2026-11-25 always grow the first flower, so a garden saved before this change draws exactly as it did. No save format changed: the flower is worked out from the day and the kind (`sim.js` `species`). The 24 new flowers, each with one idea of its own:

| Kind | Flowers (the first is the old one) | The new idea in each new flower |
|---|---|---|
| bread | wheat, barley, oats | barley: long whiskers; oats: grains hang down and sway |
| water | bluebell, grape hyacinth, forget-me-not | grape hyacinth: a bunch of tiny beads; forget-me-not: five small flowers in one head |
| home | tulip, crocus, hollyhock | crocus: a cup open to the sky with orange threads; hollyhock: cups up a stalk with a bud on top |
| family | daisy, aster, gerbera | aster: many fine rays; gerbera: two rings of rays round a dark eye |
| friend | cosmos, zinnia, sweet pea | zinnia: tiers of petals; sweet pea: shaped like a butterfly |
| health | rose, peony, camellia | peony: a ball of petals; camellia: petals in a spiral |
| rain | snowdrop, lily of the valley, iris | lily of the valley: bells hang in a row from an arching stem; iris: petals up and petals down |
| rest | moonflower, evening primrose, lotus | evening primrose: a notch in each of four petals; lotus: a cupped fan on a leaf |
| work | lavender, foxglove, lupin | foxglove: freckled bells on one side; lupin: the colour pales up the cone |
| tree | myrtle sprig, cherry blossom, fern | cherry blossom: a petal keeps falling; fern: an uncurling spiral |
| light | sunflower, marigold, dandelion | marigold: ruffles; dandelion: a seed drifts away |
| something else | star flower, passionflower, allium | passionflower: a crown of threads; allium: a globe of tiny stars |

**Languages.** All words are in `words.js` (English and Turkish, `kit/i18n.js`); the settings card has a Türkçe / English button; dates follow the language; the title is uppercased by CSS so Turkish gets its own İ. The Turkish has not been read by a native speaker. The recording notice is the kit's and stays English.

**Recording.** Unchanged events (`thanks` ×3, `daily-finished`, one run ending `won`); the `thanks` event and the run summary now also carry the flower name, and the run start carries the language.

**Checks.** `bots.mjs`: the old claims, plus 36 different flowers each with a drawing and a name in both languages, the same word keys in both tables, 800 days before the cutoff drawn as before, 1000 days after it the same on every call with all three flowers in any three days, and parity with the rules on main at 1264f14 (5000 random thanks give the same saves, the same places and lights for 600 days, the same demo garden, and each kind's first flower has the old drawing numbers). `bots.mjs --mutate` runs the daily claims against a copy whose flowers ignore the cutoff and change by visit; it fails. `check.mjs` adds: the flower on the bread and light buttons for four dates, Turkish words after the language button, a one-day garden drawn larger, a sound for each of 14 actions, no flower behind the words in a 60-day garden, mean page work per frame under 8 ms while three thanks fly in a 60-day garden (measured 1.7 ms WebKit, 1.3 ms Chromium; max 4 ms), and at 320x568 in both languages every control inside the screen, the title at least 8 px from the look button, and no scroll. `kit/check/phone.mjs lab/thankful` adds the daily flower in Turkish and the old flower before the cutoff. Opened from the small games home (`?from=small`) the page shows the kit's way back on the settings card and under the tray (`kit/home.js`), and a finished day counts as a win there; `small/catalog.js` marks the page as playing in Turkish.

Fixes after review (same round). Zoom is now also capped by the row pitch once there is more than one day (`rowCap` in `main.js`): a column holds five days one above another, and at 2.1x a day's flowers reached into the next day's from day 2. On a short screen (the iPhone 13 check profile is 390x664) the rows are already tight at zoom 1, so a multi-day garden stays at zoom 1 there; the large drawing is for a young garden. `check.mjs` asserts that zoom never pushes days in a column together at demo 2, 4 and 14; with the cap removed it fails ("demo 2: zoom 2.10 ... -4.4 px"). The kept picture uses the same cap and gives the garden a taller band again (bottom 345 at zoom 1; main had 350). A tapped flower's nod now only runs for 0 to 900 ms after the tap: the picture and reduced motion draw at time 0, where the old test let the nod's size grow without limit. The look change fade clamps instead of cancelling on a first frame that comes early.
Known trade-off, unresolved: the band now ends above the words (no flower hides behind them, see the table), so on a 664 px tall screen it is 150 px tall where main's was about 200 to 350 px, and days one row apart touch at the edges. A taller garden there needs the words and tray laid out lower; not tried.
Cutoff: the new flowers start on 2026-11-25 (`CUTOFF` in `sim.js`); days before it keep the old flowers. If this merges later, days grown between the cutoff and the merge change flower; move the date to the merge day if that matters. The parity claim in `bots.mjs` reads main's `sim.js` from git history and reports "skipped" without it (a shallow clone).

Not verified: a real phone, how the sounds feel (they were counted, not heard), the share sheet itself (headless downloads the picture instead), a real second day, Turkish wording, and whether the new flowers read as the flowers they are named after at button size (foxglove and fern are the weakest drawings).

## 2026-11-25 — the way back to the small games home

Already wired to the home. The way back and the recording notice and switch now follow the page's language when it changes (`lang` passed to `kit/home.js` and `kit/lab.js`). The home shows this game's progress out of the count in `experiments/small/catalog.js`, which `scripts/small-catalog.test.mjs` keeps equal to the game's own.

## 2026-11-26 — the first minute

Evidence from the lab records: two visits to this page had no matching run. A run starts on the first thanks, and an unfinished run is sent when the page is hidden (checked in a harness: one thanks, then hide, sends a run record), so either no thanks was given or recording was off for that visit (the page plants and saves a thanks with recording off, and records nothing). Which it was is unknown (corrected 2026-12-07: this note first read the missing runs as no thanks given). The cold open was an empty field of grass above a tray of twelve buttons, with nothing to show where a thanks goes or what it does. A scripted player needs one tap and about 1 s from a cold open to the run start, before and after this change (1.0 s WebKit iPhone 13, 1.1 s Chromium Pixel 7, 0.8 s of that is the script's look before tapping); that number cannot move. The work is aimed at the visitor who does not tap.

Variant a (the default; `?v=b` is the page as it was, for comparing):

- **Today's bed.** Until the day's third thanks, the place where today's flowers will grow is dug soil with a glowing seed for each thanks still to come, so an empty garden has a place to look. Garden look only. It is left out where it would sit on the words (a short screen such as 320 x 568 leaves the garden little room).
- **The tray invites.** On a day with no thanks yet the buttons breathe in a slow wave. A first visit (no saved days) says "Tap something you are thankful for." under the line.
- **A first-time hint.** After 3.5 s on a first visit without a tap, the kit's tap hint (`kit/hint.js`, key `thankful:hint`) shows a finger on the tray. It goes on the first thanks and never comes back; a player with a save never sees it.
- **Each thanks answers.** The flower's name and the kind (or the player's own words) rise above it as it opens, petals burst from it, and the phone gives a short buzz (`navigator.vibrate` where the browser has it; three pulses on the third thanks).
- **Butterflies.** Each completed day brings a butterfly, up to seven, resting on flowers and flying between them; the new one flies in when the day is completed. They are worked out from the save (completed days), so nothing new is stored. They are in the kept picture too.
- **Tomorrow.** Under a finished day, the flowers today's kinds will grow tomorrow, drawn small with their names: a reason to come back.

No storage key or save format changed (the check reads the save's keys). Recording is unchanged.

Checks: `check.mjs` adds a first-minute section on both engines: the bed with three seeds above the words, the first-visit line, the breathing tray, the hint after idle and gone (and remembered) after the first thanks, one seed fewer per thanks, no bed on a full day, tomorrow naming the flowers `sim.js` says today's kinds grow tomorrow, one butterfly after day one, no line or hint for a returning player, everything absent in `?v=b`, and the bed clear of the words at 320 x 568 in English and Turkish. Variant b asserts the opposite of each, so each claim has a failing case. `bots.mjs`, `kit/check/phone.mjs small/thankful` and `npm run check:lane` pass. Screenshots of each step were looked at on both profiles.

Not verified: a real phone, Firefox (the evidence came from Firefox on Android; checks run WebKit and Chromium only), how the buzz feels, the Turkish line by a native speaker, and whether a first-time visitor now taps. On the iPhone 13 check size (390 x 664) day one's flowers are still drawn small; the known trade-off above is unchanged.

## 2026-12-21 — lab-92i0 and lab-izik

Each tray choice counts once per local day. Different words under “Something else” count separately. Existing entries, including repeats, stay in the diary. See `sim.js` (`picked`, `addStar`) and the two-day case in `bots.mjs`.

The tray marks today's picks and shows how many remain. Lamps now has the same name in the title and on the button. Switching to Sky skips the opaque fade and shows a pending entry immediately. The fade lasted 600 ms in code. The reported three-second delay remains unexplained. The `secondDay` check in `check.mjs` samples the first Sky frame.

## 2026-12-22 — polish round (lab-i0qn)

No owner words for this game beyond "push and polish". Target rows, provisional, builder's:

| The player decides | The game must | The build did before this round |
|---|---|---|
| what to be thankful for today | answer each thanks and keep it | did (rounds 1 to 3) |
| whether to come back | give the return something of its own | opened the same every day; a return after five days said nothing |
| to look back | let any past day and its own words be read | one flower at a time, for 5 s, behind about 20 drags for a year |
| to stay for a year | keep growing, stay readable, stay fast | nothing new after the seventh butterfly; frame work grew with the save |

Playtest before designing (Chromium, 390x844, clock pinned, real taps): real-format saves of 0, 1, 7, 30, 100 and 365 days with gaps, part days and typed words; then 22 pinned days through the page (15 played, 7 skipped, one five-day gap, sky and lamps on the way, Turkish from day 16, keys at the end). What happened:

- A year looked like a month: 25 days on screen, no sign of where in the year a drag stood, the label "Tue 6 Oct" without a year, and it covered the tapped flower.
- Mean page work per frame was 1.9, 2.7 and 6.8 ms at 30, 100 and 365 days with the same 65 to 77 lights on screen: every day was worked out, then thrown away.
- Sky and lamps still said "new flowers tomorrow" with flower previews (lab-92i0's comment).
- Typed words could only be read one tap at a time. Returning on day 14 after five days away: the same screen as any day.

Slices, each with its pass line written first, and the result:

1. **Long garden cost.** Pass: lights drawn equal the lights of the whole garden at three pans; a year within 1.6x + 1 ms of a month at 4x processor slowdown. `back.js visible` picks the columns that can be on screen; counts are kept between changes. Result (Chromium, Pixel 7 profile, 4x slowdown): 6.9 ms a frame at 30 days, 8.4 ms at 365, a ratio of 1.2 where it was 3.6. `bots.mjs --break=cull` drops an on-screen day and fails.
2. **Sky and lamps wording.** Pass: no "flowers" under a finished day there, no Tomorrow row. Done (`infoPlain`).
3. **Looking back** (`diary.js`). Pass: any month in two taps, a day's words on the device, one more tap stands in the garden on that day with its note clear of the flower; inside 320x568 in Turkish; by keys; nothing of it sent. A card a month at a time: the month's flowers as a wreath, counts, the three kinds given most, a row per day with thanks (a day without thanks is not listed, so no gap shows). The flower note now reads the whole day, gives the year for another year, and stands beside the flower. Month signs stand over a garden of more than five columns.
4. **Coming back.** Pass: an open day with a past shows one earlier day by how long ago it was, never a gap or a count of missed days; none on a first visit. `back.js memory`: a year, a month, a week ago, yesterday, else an earlier day fixed for the day. It shows that day's flowers; the words wait in the diary. On screens under 700 px tall it stands under the tray in the drag hint's place, so the garden keeps its room (the diary is also on the settings card and under a finished day).
5. **A garden that keeps growing.** A tree on the far hill for every 30 days with thanks, up to twelve (`grove`), from the save, nothing stored.
6. **Wildcard, as an option: the sky follows the clock.** Settings card, `kit/settings.js`, key `thankful:set:hours`, default "Always night" (drawn by the code path it always had). "Follows the clock": dawn and dusk glow, a low sun, the real moon phase, stars and fireflies by night. The day sky stays deep so the cream title keeps about 5:1. Garden look only. The run start carries the option; the run summary carries `back` (times the diary was opened, a count).
7. **Second wildcard: the month wreath** can be kept as a 1080 px picture: flowers, month, counts, no words (`check.mjs` reads every string drawn).

Decisions: night stays the default (the small games are night games; the owner can flip it from the counts). The day to remember shows flowers, not words, so a glance at the phone reads nothing private. No season in the garden: a season needs a hemisphere and the page knows no place. Default look unchanged, measured: with reduced motion on a finished day of a 3-day and a 20-day save, the garden canvas is pixel for pixel main's (hash equal); sky and lamps equal main's drawing once the Tomorrow row is gone (their band is 82 px taller). `thankful:v1` is untouched: the check compares a year-long save byte for byte after the diary, the option and the wreath.

After the slices the 22-day walk and the year save were replayed on the final code: every return day named an earlier day (yesterday, a week ago, an earlier day), sky and lamps finished with "Day 7 · 20 thanks", the save kept its four fields and no error was logged.

Tried and dropped: the note placed above or below its flower (it met the words on the upper rows; beside it works at every size); the memory button above the tray on short screens (at 390x664 it left the garden a 60 px band); a shadow disc for the moon phase (showed grey at dusk; only the lit part is drawn now).

Not fixed: butterflies still stop at seven. At 320x568 a grown garden's flowers still stand behind the words (the known trade-off above; the notice text is four lines there). The 3 s blank Sky of lab-92i0 was not looked for again. Lamps and sky have no trees, month wreaths use garden flowers in every look.

What no person has played: all of it. No person has opened the diary, seen a year-old garden, the clock sky at a real dawn, or heard anything here. The Turkish strings are unread by a native speaker. Real phones: frame cost is from desktop Chromium slowed four times.

Review fixes, same day (independent review of PR 1148; pure rules in back.js, claims in bots.mjs with `--break=trees|note|signs|sun`):
- Trees moved against their hill when the garden was dragged: `treeX` now adds the hill's shift. Seen in a browser at three pans.
- A note wider than the room beside its flower covered the flower: the page narrows it to `noteRoom` (its words wrap) and `notePlace` stands it beside, 8 px clear. Tried first: above or below the flower; at 390x664 with the tray open neither fits the garden band. A tall note may reach over the words under the garden; it is in front and a tap goes through it.
- Month signs: one per column, every month that begins there named, the year wherever it changes (`signs`); words cached.
- Diary: cleared in another tab, the card empties and closes. A day row's label is only "Show this day in the garden"; its date and words are its description (aria-describedby), so a recorder of button labels cannot carry a typed word (check asserts it; fails on the old diary.js).
- Sun is up exactly while the sky has day in it (05:30 to 19:30). One-thanks month reads "1 thank · 1 day"; a wordless spark reads "Something else". `check.mjs only=` with an unknown name fails.

## 2026-12-23 — the notice says that typed words are not recorded

A playtest asked whether the words typed under "Something else" are recorded. They are not, and no earlier version recorded them: the run holds a count for each thanks (`{ n }`), the look, the day kind and the language, with no input trace since 2026-12-02. From 2026-11-24 to 2026-12-02 a run also held which button was tapped (`kind`, "something else" for typed words) and the flower it grew, and the trace held "a key was pressed" for typing. The words are in the save (`thankful:v1`, and in the account of a player who signed in) and on the picture a player keeps or shares. The recording notice (`also` in `kit/lab.js`) and the card with the text box now say so, in English and Turkish. `check.mjs` types a word and looks for it in every record sent.
