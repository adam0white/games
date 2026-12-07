# Stranger playtests

Written 2026-12-07. How the lab gets people who know neither owner to play Lantern, and how it reads the result. Lantern goes
first; the same steps work for the next game. **Nothing here is posted yet.** Every channel below is a public post or a message
to people outside the lab, and those wait for the owner's employment and IP clearance (todo item `lab-f83`, answer expected the
week of 2026-12-14). Agents prepare; the owner posts.

| File | What it holds |
| --- | --- |
| [lantern-links.md](lantern-links.md) | One invite link per channel, each with its own tag, and how the tag reaches the records |
| [lantern-freeze.md](lantern-freeze.md) | Which build strangers play, how records name it, and what may change during the run |
| `scripts/playtest-gate.mjs` | The gate count per channel, from the private lab records (a local script; there is no public page) |
| `scripts/playtest-fresh-link.mjs` | A fresh-browser run from an invite link to a dawn, on an iPhone-sized and an Android-sized browser |
| `experiments/kit/ask.js` | The one end-of-session question, "What almost made you stop?" |

Post drafts and the itch.io page text are kept outside this public repository (they name accounts and channels the owner has
not opened yet). The lead knows where.

## The gate

Set by the owner on 2026-12-01 and written in [docs/publishing.md](../publishing.md#the-gate-strangers-finish-without-help):

- **Finish.** After the first 10 new browsers, stop and rework the first session if 1 or none reached a dawn in their first
  session; otherwise continue to 29 and pass at 6 or more.
- **Recommend.** A recommendation counts when a player's shared link brings someone in within 7 days. Stop if none of the first
  10 shares; otherwise continue to 29 and pass at 4 or more recommending players.

`node scripts/playtest-gate.mjs` prints both verdicts and this table per channel: invitations sent (typed into the private
config by hand), starts, first-session dawns, dare arrivals (counted apart: a dare has no dawn), shares, recommendations and how
many people answered the question. The script's header says exactly how each column is counted.

### Who counts as a new browser

The 2026-12-01 lab-data analysis found heavy id churn: one phone made five player ids, so counting ids counts the owner's own
phone many times. The gate therefore counts a browser only when all of these hold:

1. Its first record came from a link with a channel tag (`env.src`). The owner's and testers' devices open the site from
   bookmarks and the hub, which carry no tag, so churned ids on those devices never count. **Owners and testers: do not open
   an invite link to try it.** To check a link, add `&labRunSource=agent`, which marks the records as an agent's.
2. Its first record arrived after the gate opened (`opens` in the private config), counting every id seen in the same tab
   session as one browser, so an id that churned inside a known tab is not new.
3. It is not an agent run (any automated browser is marked), not an id made by switching recording back on (`idFrom:
   'switch'`), and not on the private `exclude` list.

What it cannot see: a person who switched recording off, or whose browser sends Do Not Track or Global Privacy Control,
sends no records and is not counted (the anonymous visit count, `node scripts/referrals.mjs --src <tag>`, still shows the page
opens per tag). A person who plays on two devices counts twice.

### Recommendations

A link a player shares (a dare, Pass the Flame, a race room, a club, a day card) carries `src=friend` and, since 2026-12-07,
`via=<channel>`: the channel that first brought the sharer's browser (`experiments/kit/friend.js`). A friend who arrives is
counted for that channel when the arrival comes within 7 days of a sharer's first session and after the share. A dare
arrival is tied to its sharer exactly (the dare's river seed is in both runs); an arrival by another link cannot be, so for
those the script reports "at most" that many recommending players. No player id travels in a link.

## The run, step by step

1. **Before the clearance answer (agents, this week).** Freeze the build ([lantern-freeze.md](lantern-freeze.md)). Run the
   fresh-link check on both browsers against live and read its findings. Keep the drafts current with each channel's rules.
2. **Clearance answer arrives.** The owner does the list below.
3. **During the run.** Each day, the lead runs `node scripts/playtest-gate.mjs` and reads the answers to the question
   (`--answers`, private). New invitations are typed into the config's `sent`.
4. **After the first 10 new browsers.** Read the finish verdict. Stop, or continue to 29, as the gate says.
5. **When the run ends.** Remove the Lantern entry from `docs/retune-frozen.json` (retune passes skip Lantern while it is
   there) and log the removal in `docs/retune-log.md`.

### The stop rule

- **Two people stalling at the same place earns one fix and a retest.** A stall is a first session that ends (or an answer to
  the question that names a place) at the same screen, lesson step or hazard as another person's. One person's stall is
  logged, not fixed. The fix is the smallest change that removes that stall; the retest is the fresh-link run plus the next
  new browsers. The fix is a change during the run, so it follows [lantern-freeze.md](lantern-freeze.md): a new build label.
- **No further review rounds before the first ten.** No blind-pair or reviewer round, no new modes, no retuning, until 10 new
  browsers have played. Difficulty stays the owner's call (`AGENTS.md`).
- A crash or a stuck screen is fixed at once and does not wait for a second person.

### When clearance arrives: the owner's list (about 30 minutes)

1. Answer `lab-f83` in the tracker (cleared, or what is still not allowed), so agents can see it.
2. Write the private gate config with `opens` set to the time of the first post (the lead can do this).
3. Create the itch.io account, or lend one; then create the Reddit account, or lend one. Agents do not create accounts.
   Reddit subreddits may filter posts from new accounts, so an account with some history is better.
4. Read the drafts. Change anything that does not sound like you. Each says plainly that AI agents built the game under one
   person's direction.
5. itch.io: make the page from its draft (kind: a link out to the full game, not an upload; the disclosure answers are in the
   draft), and publish it.
6. Send the forward-chain message to the current testers (each sends the link to one person who knows neither owner).
7. Post to the first Reddit channel only, with its own link. The other Reddit channels follow a few days apart, after the
   rules check in each draft.
8. Join the next itch.io playtest-exchange jam when one is open, if you are willing to play three other games yourself (its
   rules ask that of each entrant).
9. Tell the lead which posts went out and when, so the counts can be read against them.

## Log

- 2026-12-07: plan, links, gate script, question and freeze procedure prepared. Nothing posted.
