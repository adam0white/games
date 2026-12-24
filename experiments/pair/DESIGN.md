# Know Each Other: design (round 2, 2026-12-02; round 4, 2026-12-03; round 5, 2026-12-04 below)

A quick, light game for two: "How well do you know each other?" On one phone (pass and play) or on two phones. About
seven minutes on one phone, under six on two.

## Play

- Eight questions per game from a bank of 59: 32 tastes (dinner, scents, a dream weekend), 10 wishes (what they would
  never buy themselves, an upgrade, a day off, a thing or a day out), 17 light ones (the alarm, karaoke). Each game draws
  4 tastes, 2 wishes and 2 light ones; the light ones never sit side by side. Four tap cards with a drawn icon each. No
  typing.
- Every question, both players answer both sides: their own pick, then a guess of the other's. On one phone: hand over,
  pick for yourself, guess the other, hand back, the other does the same, reveal together. Who goes first alternates.
  On two phones both answer at once on their own phone.
- The reveal shows both rows: what each picked and what the other guessed, marked right or wrong (word and colour).
  Score: right guesses both ways, out of 16. Both right in a row makes a streak.
- End: the score, a playful title, each one's right guesses; then "What you found out": a pair profile from the traits
  of their own picks ("The Daredevils"; Ada: blanket fort builder), where they picked the same, and what each one
  "secretly likes" (picked and the other missed).

## Colours

Each player picks one of six colours (each at least 3:1 against white). On one phone the page takes the colour of the
player whose turn it is, and a band at the top names them: never colour alone. On two phones each picks on their own
phone; the colours travel inside the sealed profile, and when both pick the same, seat 0 keeps it and seat 1 takes the
next free one, on both phones alike.

## About you (at the end, optional)

After "What you found out", each player is asked once: age range, gender (optional, "prefer not to say" is the
default), and which fit: parent, student, works, cooks, travels, has pets, outdoorsy, creative. Skip saves "asked" so it
is not asked again; a link on the menu ("About you") opens it any time. These are never guessed: they shape the next
draw (a question with `need` comes only when both ticked that tag; `boost` makes a question three times as likely when
either did; `grown` questions are not asked when either is under 18) and add one idea line per tag to the other's
cheat sheet. Gender picks the gift (owner, 2026-12-24; until then it steered nothing): for a woman or a man each
detail line is the one written for that gender (`words.js` GENDERED), and with nothing ticked there is one general line.
"Another" and "prefer not to say" keep the plain lines, and no question is gated on gender. The ideas are worked out on
the phone that shows them. Nothing of this form goes to the lab (owner, 2026-12-24). On two phones a player's own
details go to the partner's phone sealed (both phones draw the same questions from them), and the screen says so.

## The cheat sheet (not advertised)

After "What you found out" (and About you), a small card: "Psst, a little cheat sheet". On one phone each player looks
alone ("Only Bo looks"). It turns what the OTHER player picked for themself into gift ideas and small gestures, the
surprises first (what the viewer guessed wrong), then the rest, then one line per detail. Up to six lines, four on a
short phone. Kept on this phone (`pair:notes:v1`, unchanged), opened again from a quiet "Your notes" link. Nothing about
gifts appears before the end, on the menu, the title, games.json or the catalog.

## Two phones

- No accounts. One phone makes a four-letter code (shown, and a link to share); the other types it or opens the link.
  Through the existing table server (workers/lab-ai Table, kit/room.js): `pair` is a two-seat game there with no
  referee.
- Pairing: an ECDH P-256 key exchange over the table; both phones show the same two "check" pictures from the pair key
  and tap Start. The pair (id, key, partner's name, colour, details) is remembered on both phones (`pair:pairs:v1`, up to
  12). Next time the menu offers "Play with Bo again": one tap, both phones meet at a table code derived from the pair
  key, no pictures. Several pairs (partner, friends) are fine; each can be forgotten (two taps).
- Answers: each phone first sends a LOCK (12 bytes of SHA-256 over its two answers and an 88-bit secret from its own
  salt), and only when the list holds both locks for that question sends the OPEN (answers and secret, encrypted with
  the pair key). The other phone checks the open against the lock. So neither phone, and not the server, can see an
  answer before the other has locked its own, and nobody can change an answer after.
- What the server sees: the code, two seat keys, "Friend" as both names, the timing, the kind and question number of
  each move, and bytes it cannot read. Kept until the table is idle for a day. Never names, colours, details, answers or
  the pair key. Residual: a server changed to lie could sit in the middle of the FIRST pairing; the check pictures are
  there to catch that. A stranger who guesses a code cannot pass as the partner (profiles are sealed with the pair key).
- A reload comes back to the same table and question (the code rides in the address; a phone finds its own locked
  answers again from its locks and salt). After 12 s without the table the page offers to play on one phone.

## Privacy

On one phone answers and names never leave it. lab('pair') records only that a game started (settings, language,
one/two phones), finished (score, of, best streak, seconds) or was left (question number). The lab's input trace is
off (`trace: false`); answer cards are still `role="radio"`, labelled "Answer n", shuffled with an unrecorded draw.

## Pass lines

1. A one-phone game of 8 completes with either player first; on every question both answer for themself and guess the
   other. Known bad: one side only.
2. The score counts right guesses both ways; streaks and per-player counts agree. Known bad: every guess a match.
3. Each game: 2 light, 2 wish, 4 taste, light never adjacent; each player's sheet has at least five lines. Known bad:
   a draw from the whole bank.
4. The questions follow the details (shared-tag only for both, boost, no grown-up for under-18); detail lines on the
   sheet; EN and TR the same count. Known bad: a draw that ignores details.
5. No "gift"/"hediye" before the end, in index.html, games.json or the catalog. Known bad: a tagline naming a gift.
6. Notes: same key and shape, old notes still read (every old option id kept). Known bad: unversioned notes load.
7. Saves: an old phone keeps its names; remembered pairs survive a reload with every field; unversioned, other-version
   and broken saves read as empty. Known bad: unversioned pairs; dropping the old names.
8. Colours: a clash moves the second player; free picks kept; the turn band names the player; contrast. Known bad:
   both holding one colour.
9. Two phones (bots through the real table rules; and two browser contexts against the real Table class): same key,
   questions and answers on both, colours synced; peek: nothing of A's answer reaches B before B locks; a reload
   mid-question; the server holds no name, colour, detail or answer. Known bad: opening before the other locked; a
   guessable lock secret.
10. The lab hears the score, the total, the best streak, settings and mode only. Known bad: a summary with answers.
11. A whole game takes 5 to 8 minutes on one phone, less on two (estimate).
12. Bank and words: 50+ questions, four options, icons, traits; Turkish complete with the same number of ideas; every
    word the page asks for exists; respectful words; gender steers nothing. Known bad: a Turkish idea dropped.
13. No scroll or overlap at 320x568 on the play screens, English and Turkish (the about card scrolls with Save kept in
    reach).

## Round 4 (2026-12-03, owner feedback)

- Bank: 113 questions (62 tastes, 22 wishes, 29 light), each game still 8. 110 of them end with "None of these" and
  "Something else": fixed option ids, never free text; they score like any card and give no gift idea.
- One screen per question: a "You" row and a "Them" row of the same shuffled cards; either can change until Submit. The
  number of changes, the time, and whether the "Them" row was tapped first are kept as play cues.
- One phone: a setting (and a one-tap offer on the first hand-over) for "all in one go": each player answers every
  question in one turn, then the reveals run together. Default stays turns.
- Keep going: after 8, a card offers 4 more (up to 5 sets) or "See how you did". Two phones: both must tap Keep going;
  either one's "See how you did" ends it for both. Stop early: on every play screen; it ends the game only when both
  agree (on two phones a stop vote is a move; the other phone gets a line with a button).
- While waiting on two phones: answer ahead, a just-for-fun question nobody scores or keeps (16), About you, a nudge
  (vibrate and shake, at most one per 10 s) and six emojis (sent as an index, at most one per 1.5 s).
- Hidden gift guide: the phone that makes the code may tick "keep the gift ideas for me" (round 5: always offered on
  the making phone, beside the code, with one line of help; it can be unticked). The tick rides in its sealed profile and is remembered for that pair. The other phone then never
  builds, offers or shows a sheet. Limit: it is the same static code on both phones; a partner who reads the source or
  the storage can find out a sheet exists. Nothing of A's sheet ever goes to B's phone.
- Fill for a lazy partner: About ... can be filled for the other player (one phone: for the other player; two phones:
  for the partner, kept only on this phone and offered only where the ideas are shown). Their own answers win; filled lines say "you said".
- Play style: from the picks alone, a kind word per player (Kindred spirit, Sharp eye, Open mind, Easy-going, Free spirit): never a score of a person.
- Default names: two random animals (24, EN/TR) instead of "Player 1/2".
- Share: the score and the address, never an answer.
- Argue it out (after the first set, on the keep-going card): 8 s, looks like a button-mashing contest (the bar follows
  the pushes). Three variants: tug of war (Pull! / Let go), last word (But... / Tell me more), who is right (I am right! /
  You might be right). The reveal: whoever gave way wins; both gave way, both win (and who was first); nobody, nobody.
  Two phones: each plays blind; the tallies meet over the table (plain push/give counts, not secret) and both phones show
  the same reveal.
- Other games for two: the keep-going card shows a pointer that grows with play (k = sets in this game + games finished
  on this phone, at most 2): nothing, one line, a card of three, then "picked for you two" with a bold text link (round 5; a big button before). Once per
  set, never in the way. The end screen lists all of them with a playful pick from the pair's trait (made up, not
  measured).
- Follow: on two phones a tap on another game sends [GO, game index, room] to the partner, who gets "Ada went to Paper
  Pitch, join them?" with one tap. Paper Pitch gets a fresh room code so both land at one table; the others just open.
- Club: at the end of a pair's second game together on two phones, "Race together": one phone makes a friends' club
  (kit/club.js, name of the two animals, never player names), its code goes sealed over the table, the other joins with
  one tap; both get the /today/?club=CODE link.

## Round 4 lab record

rec.start: settings, language, mode, flow, n (until 2026-12-24 also the About you ids per seat, `about`; no longer sent). Events while a run is open: `round` {q, k, p, s, g, hit, mirror, ms, ch, them, mode, flow} per seat and
question; `more` {sets}; `stop` {k}; `poke` {kind}; `argue` {v, kind, seats: [{p, push, give, win, loud}]}; `promo`
{step, shown, tap} (slugs). Outside a run (own record): `promo` taps from the end screen and follows, `club` {kind:
make|join}. End: score, of, best, rounds, sets, stopped, seconds, cues per seat {style, mirror, right, extra, them, ms,
ch}. Never names, free text, colours, the pair id, club or table codes.

## Round 4 pass lines (check.mjs section 13 and link-check.mjs)

14. Hidden guide: B's phone computes no sheet when A hid it. Known bad: `hideleak`.
15. Stop needs both. Known bad: `onestop`. All in one go never shows the other's answer before both answered. Known
    bad: `batchpeek`.
16. Lab records carry no names or free text. Known bad: `labname`. None/other on most questions: `noextra`. EN/TR keys
    and idea counts: `trkey`.
17. Argue: over 2000 random tallies the one who pushed more and never gave way never wins. Known bad: `pusherwins`.
18. Other games grow none, line, card, pick. Known bad: `promoflat`. Follow indexes fixed, unknown ignored, room only
    for pitch: `followshift`. The club code travels sealed: `clubopen`.

## Round 5 (2026-12-04, owner: "make a room shouldn't be the easy option there ... less cognitive load")

- The screen rule (screen-rule.js, the one source; check.mjs section 14 reads index.html with it, the browser checks
  read the live page). A view is one screen in one state (at most one `[data-step]` group showing). In every view: at
  most ONE main action (`.main`); at most THREE actions in all (main and plain buttons, `a.button`, and Nudge where the
  bar shows); at most THREE quiet controls (`.quiet`, `.link`; "Stop early" is one). Not counted: anything inside a
  `.more` area, picks (answer cards, chips, swatches, the argue buttons), toggles that stay (language, sound, a settings
  row, the emoji bar), controls of one list row (`.rowCtl`), the pause button, the notice line, plain text links.
- Button order: in a stack the main action is on top; side by side it is on the right. Back is a quiet button at the
  bottom left of the card (`.backRow`), on every screen that has one.
- Menu: one main button. A saved pair: "Play with <name> again" (the most recent pair only; the others are under
  "Saved partners" in step 2 of the two-phone screen). No pair: the way played last (`pair:ui:v1`), else "Play on this
  phone". Names, colours, the flow setting, sound, About you and the notes are folded under one "Names, colours,
  settings" button.
- Two phones, five numbered steps, one showing: 1 your name and colour (skipped on a phone that has a name), 2 make a
  code or type one, 3 share the code (it stays on screen with "Waiting for the other phone to open the link"), 4 both
  check the pictures, 5 Start (after the tap: "Waiting for <name> to tap Start"). The step line is hidden for an
  invite, a remembered pair, Play again and errors.
- An invite (`?room=CODE` on a phone that has no seat key, no pairing key and no saved pair for that code): "You are
  invited to play", the name and colour row with an animal name filled in, Join as the one main button, a quiet "Start
  my own instead". Nothing is joined before the tap. A phone that does know the code (a reload, an old link) goes
  straight back to its table as before.
- A join that cannot work says why and offers one next step: nobody else at the code ("Make my own code", and it keeps
  waiting), the sender has left (same), two phones already there (same), another version (Reload), no connection (Try
  again). "Play on this phone" stays as a quiet link.
- Wait: "Answer the next one" is the main button with one line of help; the fun question is a plain button, About you a
  link. End: the score, then "What you found out" as the one main button; after it Play again is main, the sheet and
  share are quiet, the club and other games sit under small headings, Menu is the Back button.
- Hand-over on one phone: a holder who answers twice in a row (every question after the first) reads "<name>, keep the
  phone", and the hand-over picture stays still (sim.js `keeps`).
- Answer cards are named by their own words (`aria-labelledby`), not "Answer n". Each row label carries a dot in that
  player's colour. Main buttons are dark ink on coral (4.85:1; white was 2.73:1); the focus ring is dark coral (4.57:1).
- Kept sheets: a pick with a second idea gets "Another idea" (62 options have one).
- Keep, Delete and Delete all write first; when the phone refuses, the screen says so and nothing changes on it.
- A fresh rematch on one phone: the next game draws none of the questions of the game before it while the bank can
  fill a game without them (sim.js `newGame` `skip`). Two phones keep the old draw: a seed must give the same questions
  on a cached old client.
- Wire version stays 2. New storage: `pair:ui:v1` `{ v, mode }` (localStorage), `pair:table:v1` `{ v, code, made, hide }`
  (sessionStorage: the maker's role and tick survive a reload of that tab).

## Round 5 pass lines

19. check.mjs section 14: the screen rule on every view index.html can show. Known bad: `twomains`.
20. check.mjs section 15: hand-over never passes the phone to its holder (`passself`); a rematch repeats no question
    (`stalerematch`); main buttons and the focus ring reach 4.5:1 (`lowcontrast`); the page statics.
21. entry-check.mjs: every way of arriving with a code (fresh, named, paired, dead, full, stale, reloads). Known bad:
    `MUTATE=inviteasmake`.
22. page-check.mjs: one phone at 320x568 TR and Pixel 7 EN, the rule on every screen, and the storage refusals, the
    second idea, the answer names, the badges, the rematch and the lab trace. Known bad: `MUTATE=trace|blindkeep|
    answern|oneidea|twomains|selfpass|stale|nobadge`.

## Round 6 (2026-12-04, owner after real play on two phones)

The owner's words and what each became are in NOTES.md ("Round 6"). The parts a later round must keep:

- Wire 3 (link.js `WIRE`, net.js). Three moves added at the end of the list; workers/lab-ai is unchanged.
  - `STATE [12, index]`: what this player is doing, an index into `STATES` (`answer, wait, fun, reveal, paused, argue,
    about, more, end`; only add at the end). Sent after everything the other phone waits for; at most 150 a game.
  - `PAST [13, part, 6 ints]` twice: a sealed bitmap of the bank, one bit per question this phone has played with this
    pair (bit = the question's place in the bank; the bank only grows at the end). The game is drawn once both are in.
  - `ARG [14, try, what, value]`: argue it out in step. what 0 "I'm in", 1 "never mind" (only before both are in), 2
    my push count so far (only while it runs). A try starts at the move that makes both seats "in"; both phones start
    their countdown from that move. The final tallies still go as ARGUE (round 4), so the result is the same on both.
  - link.js keeps a send budget: STATE and ARG push counts go only while this phone sent fewer than 12 frames in the
    last 10 s and at most one every 0.7 s (the table closes a socket above 20 writes in 10 s).
- The draw: `newGame(bank, { known })` swaps at most one question (two once 16 are known) for one both have played,
  of the same kind, and names it in `g.again`. With no `known` the draw is the round 5 draw for this bank.
- The status strip (`#strip`) is the top of every play screen on two phones and shows only the other player.
- Just for fun and argue it out are panels moved into a slot on the screen they were opened from; they are never a
  screen. `show()` closes the fun panel when the screen changes.
- The end hub: `g.hub = { learned, sheet, argue, fun, fill }`; every side trip ends in `toHub()`. Screen rule 4
  (screen-rule.js): `.hubRow` buttons are rows, at most five on a view; the one with `.main` is the view's main button.
- Names: `setMyName` and `setMyColour` (main.js) are the only writers; `pair:me:v1` leads and player 1 of
  `pair:local:v1` follows. Merge once: saves.js `mergeWho`, marked in `pair:who:v1`.
- Lab, new (ids and numbers only): event `fun` `{ q, o, p, ms, ch }`; event `cues` `{ p, style, clues }` at the end
  of a game; the round record gains `again` and `was`; the end record gains `again` (how many came back).
- Options: every question has five real options; the merged opt-out is `<question>.none` (an old `.other` reads as it).

## Round 6 pass lines

23. check.mjs section 16: hub rows (`hubrows`), one name (`nomerge`), again (`manyagain`), the strip's move last
    (`statefirst`), argue needs both (`solostart`), cues only over "steady" (`socialover`), the pause line
    (`pausehold`); section 3 `bankProblems` holds the bank rubric.
24. link-check.mjs: the strip (answering, locked in, fun, away, paused), the fun panel in the wait screen, Submit then
    Pause (`MUTATE=pausehold`), an older page told to reload, argue (alone starts nothing: `solostart`; both live
    within 0.5 s: `latestart`; a held button: `nohold`), the hub round trips, filling in for the other from the hub
    and the wait screen, the question that comes back, argue and fun inside the hub, `fun` and `cues` in the lab
    (`funsilent`).
25. page-check.mjs: one name in both ways to play (`othername`), the reveal lines, the hub and its ticks
    (`hubforget`, `sixrows`), hold and tap (`nohold`), each player's fun pick in the lab (`funsilent`).
