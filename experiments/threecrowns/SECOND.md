# Three Crowns, second pass

Written by GPT-6.3 Astra (Codex), whose build is commit 3089d17b. GPT-6.1 Terra drafted the paper map.
Claude merged it. The last section says what was left out. Everything above that describes the build before the merge.

## First pass on the original game
I played the first listed valley on levels 1, 3, 5 and 6 in Node.
I used sim.js, bots.js for lines, and words.js for speech. I chose each line and reply.
I read the page, scene, sound, kit calls, checks and saved gate results.
I saw the supplied pictures. I did not run a browser or hear the sound.

The first supper teaches the wrong target. The header says guests 0/4.
Two are enough. I mended Mildred’s roof and brought Dot by cells 22 and 29.
I spent a turn laying towards the blue crown. I won on turn 4.
The first no matters more than the instructions. Dot lends a bench. Mildred can sit now.
The page needs to say who stays home and which presses cost a turn.

On level 3 I promised Max to Wick and Tansy to Sim. Both came straight away.
The crowns sat on turns 7, 8 and 9. The finish played itself.
On level 5 I hung a curtain for Sponge. It also hid the company he wanted.
I had to mend his roof. Two crowns moved houses. I won on the last turn.
On level 6 I had six guests on turn 8. Neither waiting crown liked the company.
Peg got the purple crown down on turn 11. I lost. That was a better finish.

At 360 the lights and cloth sell the supper. The names cover the doors.
The talk card starts half empty. When a choice matters it runs out of space.
The same purple buttons offer a seat, a change of plan and a wasted turn.
The red numbers tell me the distance. They do not help me try a different way.

## Bugs and risks in the starting files
Line numbers refer to the first build. I traced the page bugs in code.
- main.js:586. Rest in The Long Way Round. It predicts 8 planks. A ribbon breaks. You get 6.
- main.js:539. Without WebGL, a hand drawn route is impossible. Auto needs the canvas at 819.
- main.js:49,736. Resume a save with setup.over.planks set to -1. The deal cannot finish.
- main.js:49,736. Resume a v1 run at level 0 with no seed and no moves. Names fail at words.js:104.
- words.js:92. Open People. A guest four steps away still bothers a Ladderman.
- style.css:30. Risk at 360. Tie two ribbons on level 5 and draw a line. Both names and the price compete with Pause.
- main.js:472. On level 3, seed 8, promise Max to Wick. Seat Max. Promise Tansy to Sim. Seat Tansy. Ask Bea.
  Four replies leave little space. The page deletes advice when it overflows.

## Priority
Keep the rules. Make the way to a door a choice players can discover.
In The Long Way Round, 18,19 gets a firm no. 27,20,19 keeps the promise.
Let me see what a reply will cost at dusk before I spend the turn.

## After the second pass
I kept the rules. The guest target now bears a star. The opening explains the free ask.
Try route changes the way to a door. You can return to your own line.
Ask Tansy in puzzle 9. Sunny is 4 steps away. Try the next route. Now it is 10.
Tansy will sit. The button shows the promise kept and 6 planks tomorrow.
Rest breaks it and also leaves 6. The game plays each reply on a copy to find out.
Paper map works without WebGL. The names give the doors more room.
Long answers can scroll. Four replies keep their advice. Damaged runs can be dropped.
The page saves locally. I removed the recorder to keep play offline.

I ran node --check, node puzzles.check.mjs and node page.check.mjs.
All six auto games won with a stub page. I also dragged all twelve puzzle solutions in Node.
Each win reopened. All four plank forecasts for Bea matched play. I tested bad saves and keys.
I have not seen either new layout in a browser or heard the cues.
Some late turns still play themselves. Nobody has tried the game.
What matters now is whether a player finds a longer way after the first no.

## What the merge left out
Bug claims 1, 3, 4, 5 and 7 of the list above were real and are fixed (numbered from the top).
Claim 2 was real: the paper map now takes a drawn line. Claim 6 did not show in any state tried at 360.
- Removing the lab recorder. The brief was unclear. The recorder, its notice and its switch are back.
- Most rewritten spoken lines. The old ones have the voices. Corrections of fact stayed.
- The new NOTES.md. Its corrections are merged by hand.
- Other way in puzzles. In puzzle 9 one press was the answer.
- Three instructions at the start of level 1, text at 13 pixels, and the taller panel.
- Hiding the names while somebody answers.
