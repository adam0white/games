# Daily (`/today/`)

Called Today until 2026-12-16. The feast, the number left and the countdown: [root notes, round two](../all/NOTES.md).

## One screen, 2026-12-16

Today is one of the four rooms ([root notes](../all/NOTES.md)). Today's river leads, large. The other dailies are pictures in the fixed order of `dailies.js`: a played one no longer moves to the front, and none hide behind "More dailies". Tonight's three small games close the page. Clubs, tables, the shared river and the news moved to [`/party/`](../party/party.js), which uses this folder's parts (`pulse.js`, `clubs.js`, `river.js`, `news.js`, `follow.js`). `club.js` sends old club links there; it is a file because this page's policy allows no inline script.

## Club residents, 2026-12-22 (lab-03k0)

Party reuses the current UTC day's pulse for residents. `room.js` ranks each bot by club code and name, so Careful can show both daily scores in one spot. Keep these rows separate from club scores and presence. `scripts/clubroom.test.mjs` checks the picks, member counts and request bodies.

## Daily results and club scores, 2026-12-08

Some games save only wins. An open daily without a result now says “No result saved today”. Club cards count members who shared a score. The response for a closed club omits the reason.

The number of labels that inferred play from a save or club response fell from five to zero in each language. With two river scores among four members, the card changed from “2 of 4 played today” to “2 of 4 shared a score today”. An offline page check showed the missing result after a lost pour in both languages and the completed result after a win. The club score fixture is in `scripts/club.test.mjs`.
