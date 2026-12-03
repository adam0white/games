# Know Each Other: design (round 2, 2026-12-02)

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
cheat sheet. Gender is stored and steers nothing (no gendered gift lists). On two phones the details are shared with
the partner (sealed) and the screen says so.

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
