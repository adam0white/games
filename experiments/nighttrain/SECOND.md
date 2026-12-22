# The Night Train, second pass

## The first evening

Hale refuses the first order. Good. Then I have to decode a form.
“Track ✗ camp” leaves me guessing whether I have to replace the order.
I see a tick even when a willing gang will lay zero yards.
I can't tell that Isla's rails arrive after Maren works, that three gangs
can waste a shift on the same last yard, or that a promise costs nothing
until someone accepts it. The useful tip in words.js:32 never appears.
The train is the prize. Show me how far short I am and where tonight gets me.

## By night six

Another refusal, another pair of offers, another free visit. Skipping the
fire saves nothing. Choosing whom to visit matters, but the benefit is hidden.
Insist against a firm refusal does nothing. Two gangs can brace the same
tunnel for the price of two shifts. A last-night promise of rest has no bill.
Even a perfect run leaves me guessing how I earned the stars.

The daily repeats a middle line. The ride lets me blow a whistle.
Neither gives me a short problem to solve on the way to work. Give me a
few tight finishes in increasing difficulty, with a reason to retry each
and no risk to the line I left halfway through.

## At 360 pixels

“Promise: bonus (2)” competes with three more buttons. “Settle with Maren”
shares a row with up to seven others. “Owed a night off” hides the numbers
beside it. Yesterday's report can fill the whole speech box and bury today's
answer. “T” means both track and tunnel. “Timber” means both a job and a
purchase. “Open the line before it first” made me read it twice.

## Bugs in the original files

- people.js:37–39,55 and sim.js:83. Ask Isla for track then bridge on
  Ash Hill, seed 1. Both replies say track. The cache groups equivalent
  jobs but stores a specific job name. Rebind that name at the rules
  boundary. The adapter itself can stay untouched.
- sim.js:143–155. A gang bracing a tunnel removes the risk for a later
  gang that agreed to cut bare rock in the same shift. Risk changes with
  crew order after everyone has already answered.
- main.js:104,475 and scene.js:137. The picture sends a refusing gang to
  work. Buying a brace can also leave a tick for a job that disappeared.
- main.js:234–255,276,502. Purchases change answers but the cards show old
  energy and debts. A fire can turn a no into a yes and remove the offer
  button needed to reproduce the planned move. The telegraph promises
  the whole forecast (words.js:19) and shows six nights.
- main.js:377–414. Reload after the last Send and Resume skips rewards,
  leaves the run saved and can offer the wrong next line. Resuming from
  Pause during the train ride can try to play a closed line.
- main.js:238–239,316–323. The bill ignores tonight's accepted bonuses.
  “Nobody is working” can mean the gang worked without rails. The preview
  reveals a slip through lost output but hides the injury itself.

## What still matters after the fixes

The simple habit of offering pay first won every Meadow and Hill run
in the 20-seed check. I would watch for that habit in someone's first game.
The puzzles have clean solutions in rules.test.mjs. Nobody has played this pass.

The first saves kept orders but omitted the job each crew actually did.
In 120 old runs with a shared cache, 36 replayed every order under the fix,
eight finished early and 76 needed a new plan. That sample measures the
cache fault, not its frequency on phones. On a conflict, Resume keeps the
original in oldRun and stops at the first order that no longer fits.
