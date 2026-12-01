# Know Each Other: design (first slice)

A quick, light game for two on one phone: "How well do you know each other?" About five minutes.

## Play

- Ten questions per game, drawn from a bank of at least 40. Each is about likes: dinner tonight, a dream weekend, a
  favourite smell, a small treat, music for a long drive, a free Saturday, and light, silly ones (the alarm, karaoke,
  pineapple on pizza). Every question has four tap cards with a drawn icon. No typing.
- The two take turns being asked. For each question: hand the phone to the one being asked; they pick their own answer
  in secret; hand the phone over; the other guesses that answer; reveal together. Guessing right scores a point for the
  pair; right guesses in a row make a streak.
- The end card: "You know each other X/10", a playful title by score, and how many each of you guessed.
- Names are optional ("Player 1", "Player 2"), short, kept only on this phone.

## The cheat sheet (not advertised)

After the end card, a small extra card: "Psst, a little cheat sheet". Each player looks alone ("Only Sam looks"). It
turns what the OTHER player answered about themself into gift ideas and small gestures, each with where it came from
("because they picked: A cabin"). The mapping is fixed, written in words.js. Nothing is generated.
It can be kept on this phone (`pair:notes:v1`) and opened again from a quiet "Your notes" link on the menu, which shows
only when notes exist. "Delete notes" removes them. Nothing about gifts appears on the menu, the title, the catalog entry
or games.json.

## Privacy

Answers and names never leave the phone. lab('pair') records only that a game started, finished or was left, and the
score. The lab's own input trace records button words and tap positions, so the page is built for it: answer cards are
not buttons (role="radio" in a radiogroup, which the trace does not name), their order is shuffled each time with an
unrecorded random draw, no seed or question id is sent, and names appear only in headings and paragraphs, never on a
button.

## Pass lines

1. A full game of 10 questions completes with either player asked first ("both orders"); each player is asked 5.
2. The score equals the number of right guesses for scripted answers; streaks count runs of right guesses.
3. Each player's five questions always include at least three that feed the cheat sheet (checked over many draws).
4. The cheat sheet appears only after the end card. "gift" and "hediye" appear in no words used before the end, nor in
   index.html, games.json or the catalog line; the rendered text of every screen before the end has neither, in both
   languages.
5. Notes save under a versioned key, reopen from the menu, and delete; another version is refused.
6. Answers and names never reach the lab: every record sent (trace included) is read off the wire in a browser and holds
   no option word, option id or name. Known bad: the same page with answer cards as buttons fails this line.
7. No scroll or overlap at 320x568, 390x844, 768x1024, 1280x720 and 844x390, for every question in the bank, English and
   Turkish.
8. First tap within 10 s of opening the page.
9. A whole game takes 4 to 7 minutes (estimate: taps and reading time per question).
10. Turkish is complete: the same keys as English, none empty, every question and option in both.
