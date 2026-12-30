# games-account: optional passkey accounts

Bead lab-72tc. Owner, 2026-12-09: "Yes, accounts. Entirely optional and not pushed, with everything functioning the same
(names and saved settings across games) until cache is cleared."

An account is a random id and the passkeys that open it. There is no email, no name and no password. It keeps one
compressed body per game (and one for the site's settings), the bundle `experiments/kit/move.js` `collectSite` gathers in
`'another-device'` mode. The page is `/you/` (`experiments/you/`); the client is `experiments/kit/account.js`; the
sync rule is `experiments/kit/account-sync.js`. A guest's browser gets no cookie and never calls this Worker.

## Routes

Only `pocketpicnic.party/account-api/*`: a passkey belongs to one site, its RP ID. Every state-changing request must be
`Content-Type: application/json` with `Origin: https://pocketpicnic.party`, else 403.

| Route | Session | What |
| --- | --- | --- |
| `POST register/options`, `register/verify` | no | a new account with a discoverable passkey; sets the cookie |
| `POST signin/options`, `signin/verify` | no | sign-in with any passkey of this site; a new token every time |
| `POST confirm/options`, `confirm/verify` | yes | one of this account's passkeys again: the session counts as confirmed for 5 minutes |
| `POST passkey/options`, `passkey/verify` | confirmed | another passkey for the same account |
| `POST passkey/remove` `{ ref }` | confirmed | one passkey and the sessions it opened (this browser's too, then `signedOut: true` and the cookie cleared); never the last (checked inside the DELETE) |
| `POST signout` | yes | ends the session, clears the cookie |
| `GET state` | yes | each group's version, time and size; each passkey's creation time and a reference (not its id); a short account tag |
| `GET group/<slug>`, `PUT group/<slug>` `{ base, body }` | yes | one body; a PUT with an old `base` gets 409 and the current version |
| `GET household`, `PUT household` `{ base, body }`, `DELETE household` `{ base }` | yes | one manual Exile solo copy. All three require `X-Account` to match the signed-in account tag. A changed account or stale version returns 409. |
| `POST reset` `{ slugs }` | yes | moves each named group's version on and keeps its body, so an upload built before gets 409; `/you/` sends it when the player resets games in a browser |
| `POST delete` | confirmed | every row of the account in every table, and the cookie |

"Confirmed" means a sign-in, the account's creation or a confirm ceremony in the last 5 minutes (`sessions.confirmed_at`);
otherwise the answer is 428 and the page asks for the passkey once and tries again. Registration counts: the passkey was
just made on this device.

### Exile household copy

[Exile](../exile/README.md#solo-households) sends a validated solo replay only
after the player chooses **Account copy** and confirms the upload. The body holds
the character, valley, movement and choices. No private HF checkpoint, field
album, price notebook, party access, Lab recording or account identifier goes
in the body. This server stores the compressed file without executing it.

The reserved `@exile` row shares the existing version, quota, backup and
write limits. Ordinary group URLs and reset lists cannot name it. `GET state`
lists its version separately as `householdVersion`. Removing the copy clears
both bodies and their timestamp. One empty row counts against the group cap
until account deletion so a late upload cannot revive an old copy. An
interrupted upload can have succeeded. Check the account again before retrying.
Deploy the account Worker before the static page. To roll back the UI, leave
the compatible Worker in place while any account holds this row.

## Limits
- A body is at most 400,000 characters (D1 holds 2,000,000 bytes in a row, and a row keeps the body and the one it
  replaced). An account holds at most 120 groups and 2,000,000 bytes,
  previous copies included (413 `account full`). An update that would pass the account's cap only because of the copy
  it keeps is written without that copy (`prev_body` NULL), so a player at the cap can keep saving.
- Ceremonies expire in 5 minutes and are single use; sessions last 90 days. Expired rows, and a past UTC day's
  per-address counts and key, are deleted when a ceremony starts.
- Per address (an IPv6 /64 as one, `addressKey` from `workers/lab-ai`): `SIGNIN_LIMIT` 20 a minute for ceremony starts
  (key `options:`) and 20 for sign-in and confirm answers (key `signin:`); `CREATE_LIMIT` 6 finished registrations a
  minute; `WRITE_LIMIT` 200 PUTs, DELETEs and resets a minute per address and, separately, per account tag. All are asked before the body
  is read. A cancelled passkey prompt costs an options count, not a creation.
- At most 3 new accounts per address a UTC day (429 `daily limit`), counted in D1 (`made_by`) under an HMAC of lab-ai's
  `addressTag` with a random key of the day (`day_keys`), as lab-ai's `keyedTag` does; both go the next day. A slot is
  taken only once the passkey verified.
- At most 500 new accounts an hour for the whole site (429 `busy`), a backstop one address cannot reach alone.
- At most 2,000,000,000 bytes stored on the whole site (`stored`, kept by triggers on `"groups"`): past it new accounts
  (503 `site full`) and new groups (413 `site full`) are refused; updates and deletes always work.
- Removing a passkey ends the sessions it opened (`sessions.credential_id`), in the same transaction. A confirm or
  add-passkey ceremony can be finished only by the session that started it (`challenges.session_hash`).
- A passkey record keeps only the WebAuthn transport names (at most 8) and a credential id of at most 1,023 bytes.

Known choices:
- User verification is "preferred", not required (`requireUserVerification: false`): a passkey without a PIN or
  biometric still opens the account. Requiring it would shut out security keys with no PIN set; the account holds game
  saves only.
- Unity's file database `/idbfs` is one for every Unity game on the site, so it is not kept; `/you/` says so.
- Only plain settings merge without asking (`SETTINGS` in `experiments/kit/account-sync.js`); every other key in the
  site group is a `misc-` group and asked about like a game.

The cookie is `__Host-acct` (HttpOnly, Secure, SameSite=Strict, Path=/), a random 32-byte token; D1 keeps its SHA-256.

## Tests

- `node --test workers/account/test/` (CI "Standalone Workers"): the real migration in SQLite, the real verification
  with a software passkey (`test/authenticator.mjs`).
- `node --test scripts/account-sync.test.mjs` (`npm test`): the sync rule and the client against a server stand-in.
- `experiments/kit/check/account.mjs`: the page with passkeys in Chromium (CDP virtual authenticator) and WebKit
  (Playwright's `context.credentials`), against `wrangler dev`. Run `node experiments/kit/check/account.mjs` from the root with Lab installed. It starts its own local Worker, applies migrations and discards the test database on exit.
  Add `--households` for a focused Exile review on a disposable loopback database.
  It checks cancellation, a quota refusal and retry, a second device changing the copy,
  an early household surviving the import, sign-out during review, removal and deletion.
- `node --test scripts/exile-account.test.mjs` checks the compressed replay, the
  account turn, identity changes, failed writes and bounded decoding.
- `experiments/kit/check/account-live.mjs`: by hand only, against the live site and Worker in Chromium. It makes one
  account (the live limit is three per address per UTC day) and deletes it in a finally block, then reads D1 and,
  given a `wrangler tail` log, says whether any token, credential id, account id or body reached it. Its header has
  the commands; `REHEARSE` runs it against `wrangler dev` first.

## Deploy (by hand, from a clean checkout of main)

1. `cd workers/account && npx wrangler d1 create games-account`, and put the printed `database_id` in `wrangler.jsonc`
   in place of the zeros (a pull request).
2. `npx wrangler d1 migrations apply games-account --remote`. The migration creates three triggers (the site's byte
   counter); check they are there: `npx wrangler d1 execute games-account --remote --command "SELECT name FROM
   sqlite_master WHERE type = 'trigger'"` lists `groups_added`, `groups_changed`, `groups_removed`.
3. `npx wrangler deploy`. The route on the `pocketpicnic.party` zone is created by the deploy. A brand-new Worker's first
   deploy once failed with code 10007 (workers/OBSERVABILITY.md); run it again.
4. Check: `curl -si -X POST https://pocketpicnic.party/account-api/signin/options -H 'Origin: https://pocketpicnic.party'
   -H 'Content-Type: application/json' -d '{}'` gives 200 and options with `rpId` `pocketpicnic.party`; the same without
   the Origin header gives 403; `curl -si https://pocketpicnic.party/account-api/state` gives 401 and no `Set-Cookie`.
5. Check that the rate limit namespaces 4201, 4202 and 4203 are unused in the Cloudflare account (this repo uses
   4101-4103 and 7001-7011).
6. A body near the cap on the live D1, once: D1 limits a SQL statement to 100 KB, and whether a bound value counts is
   not in its docs (the tests and `wrangler dev` do not enforce it). Signed in on `/you/`, run in the console
   `await fetch('/account-api/group/zz-check', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body:
   JSON.stringify({ base: 0, body: 'j' + 'A'.repeat(200000) }) })` and expect 200 (then delete that account). A 500
   here means lowering `MAX_BODY` in `src/core.mjs` and `experiments/kit/account-sync.js` below 100,000.
   Done 2026-12-09 by `experiments/kit/check/account-live.mjs`: a 390,000-character body gave 200 on the live D1 and a
   400,001-character body gave 413, so `MAX_BODY` stays.
7. The root page's footer link to `/you/` shipped hidden until this Worker was live; the pull request after
   the live check of 2026-12-09 (`experiments/kit/check/account-live.mjs`) shows it to every visitor.
8. On a phone: create an account on `/you/`, then sign in on a second device with a synced passkey.

## Deploy order when a route is added

This Worker first, then the pages. `POST reset` (2026-12-23) has no migration. Old pages never call it. A new page that
meets an older Worker gets 404, and its reset goes on without the server's part.

## Roll back

- Keep a Worker that understands `@exile` after the first manual copy, even
  after the player removes it. An empty row still protects the version.
  Earlier Workers list it among ordinary groups and lack the household route.
  Revert the UI separately. For a server regression, retain the household
  handlers and state filter while reverting the faulty change.
- Off entirely: deploy with `"routes": []` (or `npx wrangler delete games-account`). `/account-api/*` then reaches the
  site Worker and gets a 404; signed-in pages fail quietly on the root page and say so on `/you/`; every save in every
  browser stays. The footer link goes with a revert of the site change.
- Data: D1 keeps everything until `npx wrangler d1 delete games-account`. Each group row also keeps `prev_body`, the body
  before the last write, to undo one bad overwrite by hand (`UPDATE "groups" SET body = prev_body, version = version + 1
  WHERE account_id = ? AND slug = ?`).
