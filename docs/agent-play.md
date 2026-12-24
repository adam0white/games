# Driving the games by keyboard (for agents and keyboard players)

Every game named here can be played without a pointer. This page lists the URL switches and each game's keys, read from
the code on 2026-12-15, and for the last fourteen games in the table on 2026-12-24. A game's own key line wins if it differs: keyboard boards carry it as `aria-description`.

## URL switches (any page)

| Switch | What it does |
|---|---|
| `?keys=1` | Keyboard assist (`kit/keys.js`). The key line sits at the top of the screen, small and see-through, for 7 seconds after it appears; press `?` to see it again. The same text is always in the board's accessible description. A held arrow repeats by itself (about 16 times a second after a quarter second), so key-down, wait, key-up moves as far as a real held key; this works in every game that loads `kit/keys.js`, now also Follow Me and Carbon Cabinet, which show their key lines too. A board counts as keyboard-focused whenever it has focus, so its ring and key line show after a mouse click too, and the board on top takes focus at load and after any click. Applies to games that use `keyBoard` (Paper Pitch, Podwire, Face Shift, Grapevine, Borrowed Time, Thankful Garden, Ring, Channels, Flock, Fox). Night Sand, Night Vine, Harvest Morning, Fix-It Stall, Follow Me, Carbon Cabinet, Saltplate, Pour and Night Bells show a key line with it (`keyLine`), and Night Sand takes keys while nothing has focus. |
| `?labNoAutoPause=1` | The game does not pause when the window loses focus or the tab is hidden (`kit/pause.js`), for playtests that share one browser. Leaving the page still pauses. The browser still slows a hidden tab's frames, so keep the page in front when timing matters. |
| `?labPace=0.5` | The game's clock runs at that share of real time, from 0.1 to 1 (`slowPace` in `kit/pause.js`). Works only together with `?labRunSource=agent`, and only in Ant Promotion, Night Vine, Harvest Morning, Follow Me, Fix-It Stall, Night Bells, Firefly Ring, Face Shift, Saltplate, Pour and The Glance. At 0.1 a 55 second night lasts about nine minutes. Each slowed run's start record says `labPace`, so leave those runs out of difficulty numbers. Ant Promotion keeps slowed progress in the open page only. A slowed run sets no best in Pour's daily or in Follow Me's Today and Endless. Sound and timers set with `setTimeout` keep real time. The Glance slows only the night's clock (holding a button, menus and pages keep real time), marks its run with the milestone `labPace 0.1` and a `labPace` field, and needs the whole address again after a reload, because the lab client takes `labRunSource` out of it. |
| `?labPlate=12` | Splitlight opens that plate (1 to 18). Works only together with `?labRunSource=agent`. |
| `?labRunSource=agent` | Marks the lab record as an agent run, and the page is not counted as a visit. Put it on every address you open: a link inside a game or to a club table can drop it. A browser that reports automation (`navigator.webdriver`) is marked without it; a cloud browser may not report it. |
| `?hint=0` | No moving-hand lesson overlay. |
| `?lang=en` or `?lang=tr` | Language. |

## Two players in one browser

`https://pocketpicnic.party/kit/two-up/?game=duel` opens the real game pages for two separate players, side by side in one tab.

| Part of the address | What it does |
|---|---|
| `game=` | `duel`, `pitch`, `pair`, `lantern-race` or `clubs` |
| `room=ABCD` | The room both players open. Without it, a new code. |
| `lang=tr` | Turkish. |

- Player 1 arrives as the one who set the table, player 2 by its link. Each has its own name, saves and seat, kept only in the page's memory: "Reload" keeps them, closing or reloading the whole tab forgets both. The browser's own player is never read or changed.
- `keys=1`, `labNoAutoPause=1`, `hint=0` and `labRunSource=agent` are always on, and nothing is recorded. Keys go to the side that was clicked last, or press "Send keys here".
- "Cut the line" drops that player's connection and refuses new ones until "Mend the line". "Duplicate player 1's tab" makes player 2 a copy of player 1's tab. A link a game shares is shown above its side, with a button that opens it as the other player.
- **Tables and rooms run inside the tab**, from the server's own room code of the same commit (`scripts/room-bundle.mjs`). So this page works in a browser whose WebSocket connections are blocked, and it says nothing about the live server or the network, nor about a room that slept and woke (these never sleep). Clubs use the live server: a club made here is real, and three new clubs a day are allowed per address.
- Only the pages of these games and `/party/` open here.

## Which build is live

`/kit/build.json` gives the deployed commit and its date, for example `{"commit":"568541c6","committed":"2026-12-15T02:38:00Z"}`. Each game with its own build also has `/<slug>/release.json`.

## Rules that hold everywhere

- Keys go to the board only while it has focus. Press Tab until the board is focused, or use `?keys=1`.
- Tab moves focus and never pauses. Escape or P pauses. A window that loses focus pauses.
- With `?keys=1`, Enter also presses the main button on a menu or card (Play, Resume, Next, Again, Rematch) when nothing has focus.
- Enter or Space presses the focused button (Play, Again, Next). After a mouse click on a button, focus stays on it: Tab to the board, or use `?keys=1`.
- On a result card, wait 0.7 s, then press Enter: most games put focus on Next or Again by then. A key held since play does nothing.
- Escape and P toggle Pause both ways, by design.

## Keys by game

| Game | Path | Keys |
|---|---|---|
| Ant Promotion | `/ant-promotion/` | Hold arrows or WASD to walk. Space uses the current animal's skill. With a mouse, hold the left button on the field to walk toward the pointer. |
| Night Sand | `/small/night-sand/` | Arrows move the hand 4 cells (Shift: 1). Space takes hold or lets go. A carry made of arrow taps keeps its sand for 0.7 s after each tap; a hand left to rest pours. The bed's `aria-description` gives the hand's cell (of 120 by 160), what it holds and the goal's percent. A hand that holds sand rests on top of the pile: it does not push down into it. |
| Follow Me | `/ducklings/` | Hold arrows to swim. Space or Q quacks and calls waiting ducklings inside the ring. |
| Carbon Cabinet | `/small/night-rubbing/` | Arrows rub the paper, 24 units a press (Shift: 10; the first Up or Down after a sideways stroke: 12, the next row), while the paper or the page has focus; a held arrow repeats. Many passes over one spot tear it; the status line warns first. |
| Face Shift | `/small/wild2-face-shift/` | Arrows stretch the part in the ring. C changes the part (or H, B, E, M, N). 1 and 2 pick the twin. |
| Harvest Morning | `/harvest/` | Hold arrows or WASD to walk. Space or E sharpens. 1 to 4 hire. |
| Night Vine | `/vine/` | Arrows move the lamp. X cuts across at the lamp. |
| Pour | `/small/wild-pour/` | HOLD Space or the Right arrow to tip the jug; let go to stop. The first drop leaves about 1.1 s after the key goes down (honey: 1.7 s) and lands about 0.9 s later; the jug tips further while the key is held. A press under a second pours nothing. |
| Paper Pitch | `/small/pitch/` | An arrow moves the ring to the point that way from the ball; the same arrow again steps to the next. Enter or Space draws the line. |
| Podwire | `/small/night-podwire/` | Left and Right move the ring. Enter or Space takes the wire. Down and Up pull it. Enter lets go. Escape puts it back. C clamps a peg. |
| Saltplate | `/small/night-saltplate/` | Arrows tune the tone (Right and Up raise it). Shift and arrows move the bow or the finger on plates that have one. |
| Splitlight | `/small/night-splitlight/` | Arrows turn the chosen part one step of 1000 (Shift: ten); a run of presses is one turn. Home, End, Page Up and Page Down work with the dial focused. 1 and 2 pick the part on plates with two. Escape or P pauses; Choose plate on the pause card opens any plate reached. On the free bench (`?free`) the same arrows turn the part, and with the bench itself focused (Tab) they carry it. The list labelled Receivers says in words which receivers have their light. |
| Seed Sling | `/sling/` | Arrows aim. Space slings. F picks a flower. 1 2 3 pick a seed. R restarts. |
| Grapevine | `/grapevine/` | Arrows move the ring. Enter or Space adds that villager and never shortens the route. Backspace takes one back. Enter on the listener adds them, and Enter again sends. |
| Alibi | `/alibi/` | Left and Right step the time. Number keys pick a suspect. Enter goes to the alibi time; there, the first Enter takes up the stamp and the second accuses. N opens the notebook. |
| Borrowed Time | `/borrowed/` | The powers are buttons (Tab, then Enter). In the gallery, arrows move the ring and Enter or Space shows the role. |
| Fix-It Stall | `/fixit/` | Hold Space to work on the item. |
| The Fox Ate the Moon | `/fox/` | Space or Enter takes hold and stays held; press again to lift. Arrows slide (Shift: fine). Press Space twice to confirm a Bow, Tour or School. Escape or P pauses. For tap-only play and later stages: `?labRunSource=agent&labAssist=1&labStage=first-bow` (or `bird`, `tour`, `school`, `street`, `night`); add `&labShow=street` for a scored show in any named part. With the agent flag, `window.__foxCue.hand` gives the held hand in screen pixels or null. `latched` reports the keyboard hold. See `experiments/fox/NOTES.md`. |
| Two Advisors | `/advisors/` | Left and Right choose a side; either arrow, Enter or Space reads on a card with no choice. A third course is a button (Tab, Enter). In the garden the arrows walk and Enter talks to whoever is near (again for what came later). Escape or P pauses. Menus, the recap, the book and the ledgers are buttons. |
| Know Each Other | `/pair/` | Tab goes to the answers, arrows move between them, Enter picks, then Tab to the button. |
| Lantern | `/lantern/` | Hold Left or Right, or A and D, to steer. Escape or P pauses; Space or Enter goes on. W or Up strikes with the Spark change; J and L steer the second boat with Duet. |
| Night Flock | `/flock/` | Arrows move the dog. H holds. Q and E whistle the outrun left and right. |
| Night Channels | `/small/night-channels/` | Arrows move the ring, and dig while the spade is down. Space or Enter lowers or lifts the spade. Z undoes the last stroke. |
| Thankful Garden | `/small/thankful/` | Buttons (Tab, Enter) for today's thanks. With the garden focused, arrows go from flower to flower and Enter shows its words. |
| Firefly Ring | `/small/ring/` | Hold the arrows to move the ring. Space or Enter puts the thread down and lifts it. |
| Thumb Duel | `/duel/` | Space taps, holds or flicks. Arrows move the paddle. 1 to 4 press the circles. Enter continues with `?keys=1` or on a focused button. |
| Body Defense | `/defence/` | Buttons for the story and the map. In a level, number keys pick a spot (the same number lets go), and arrows or WASD move where the collector rests, 30 units a press. |
| Sky Kitchen | `/kitchen/` | Needs 3D graphics. Arrows move the tray; Space or Enter chops, cooks and serves. Q swaps. In a day, Left and Right choose a guest and Space or Enter calls the next one; in a shift, 1 to 3 open a guest's sheet. |
| The Night Train | `/nighttrain/` | Buttons only: Tab and Enter. |
| My Shadow Has Plans | `/shadow/` | Arrows or WASD walk. Space waits. G says "Shade goes". Z undoes, H gives a hint, R restarts. |
| The Substitute | `/substitute/` | Buttons only: Tab and Enter. |
| Three Crowns | `/threecrowns/` | With the map focused (Tab): arrows draw the line. Backspace shortens it. Enter goes to the choices. |
| Bucket Line | `/bucketline/` | Buttons only: Tab and Enter. |
| Cinderhill | `/cinderhill/` | Needs 3D graphics. A ring on the map and one in the nest: arrows move it (Shift: four cells), Enter or Space acts there as a tap does on the map. In the nest, Enter starts a stroke, arrows carry it, Enter sends it and Escape drops it. Tab to the map or the nest first. The tutorial and the first mission are checked by keys from start to end; later missions are not. |
| Exile | `/exile/` | Needs 3D graphics. Made for keyboard and mouse together; play by keys alone is not checked. |

## Not yet keyboard-playable or not checked

Harvest Morning's carry limit display and the canvas controls of Alibi and Saltplate have no accessible names yet
(lab-r7yc, lab-eg37). Ask in the tracker before relying on a game not listed here.
