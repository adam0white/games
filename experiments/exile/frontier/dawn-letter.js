// Read one household's receipts. Dawn here is the valley's clock, never the
// player's time away. These notes lead to existing Personal conversations.
import { gone, unavailable } from './absence.js';
import { wakeAt } from './attendance.js';
import { personal, visitFor } from './story/friends.js';
import { person } from './story/people.js';
import { weatherFor } from './survey.js';

const salvage = {
  grain: ['Seven sacks and a bit', 'Three sacks for the stall, four for you. That makes seven. Come by the cart and tell me what to do with the odd handful.'],
  cart: ['The spare seat', 'You mended my wheel. You ride home free. Come sit beside me and help me settle who gets that seat when you’re away.'],
  case: ['The seal', 'You took your father’s papers. If you’ve a minute for something he never put in writing, ask me about the gull.'],
};
const mill = {
  seed: ['A straight answer', 'I tied the seed with red thread, straight as you please. Come up to the mill and look at something I can’t get straight.'],
  pot: ['An honest opinion', 'You had an idea for stretching the flour with fish. Come look at a loaf for me. I’d like a second opinion.'],
  loan: ['A small favour', 'You took a little sack on loan. Come back to the mill when you can. I’d like to borrow your eyes for a minute.'],
};

// The two replies to a first visit lead to the same conversation tomorrow.
// Mara tells a different story for each thing saved from the wreck.
const again = {
  grain: ['A few words',
    'You picked the road to the mill for your father’s barley. What would you write for the people driving past? Come tell me.',
    'You chose the bank above the ford. Mother can see it from her seat. Come help me find a few words for the spot.'],
  cart: ['Room for one',
    'Three times I had to ask that man to stand. Come by the cart. I need a way to say it once.',
    'Keep the seat open, you said. Tell me how to put that in writing so even Mother will take notice.'],
  case: ['Mother’s account',
    'You asked where your father carried Mother. Home, with a gull for company. Did he ever tell you that one? Come and compare notes.',
    'You wanted to know who got the crust. Now I’d like to hear your side. Did your father ever mention that gull?'],
  nell: ['The other way',
    'You turned the board round. I’m still laughing. Come back to the mill. I’ve a harder question and I can’t turn the mill round.',
    'You said that loaf was trying to get out. I’d like a word with you about why I stay.'],
  ivo: ['Past the bend',
    'You offered to mind the ferry. Come sit with me a minute. I’m still working out how far I’d go.',
    'You’d miss this place. I miss a sea I’ve never seen. Come down to the ferry and help me make sense of that.'],
  tam: ['A good nail',
    'You got that duck out of the wall for the lad. Come by the forge. I could use a hand like yours today.',
    'Six iron ducks. You showed the lad how to make another and now I’m outnumbered. Come by the forge?'],
  oda: ['Blue wool',
    'You named that lamb the magistrate. Come up the hill. I could use a ruling on her conduct.',
    'You gave a lamb your name. Come up the hill. I want a word with the one of you who can answer back.'],
  ren: ['On the step',
    'You asked if I went in. I got as far as the step. Come by the marsh. I could use some advice about the rest of the way.',
    'You thought the lamp meant I ought to rest. Come tell me how you leave a knock unanswered.'],
  sefa: ['Beyond “Dear”',
    'You asked who I missed. My sister. Two words, and all that blank paper. Would you sit with me at the gate again?',
    'You asked what I wanted her to know. I kept the ribbon. I think you’ll understand why I’d like you at the gate again.'],
  varric: ['The pear tree',
    'You saw the juice on my chin and climbed the tree again anyway. I’d like to sit with you a little while, if you can.',
    'You remember the one pear I left you. I remember all the others. Come up to the keep when you’re ready.'],
};

function postscript(w) {
  // A reading made later today cannot have been in this morning’s post.
  if (!(w.bellAt >= 0 && w.bellAt < w.tick - w.dayTime)) return '';
  const { weather } = weatherFor(w, w.day + 1);
  if (weather === 'clear') return '';
  return ' P.S. Needle Gate says ' + (weather === 'storm' ? 'a storm' : weather) + ' tomorrow.';
}

export function dawnLetter(w, p) {
  const s = p?.story;
  // Posts survive succession. These memories belong only to the founders.
  if (w.day < 2 || s?.generation !== 1 || !s.opening) return null;
  const yesterday = s.history.filter(row => row.day === w.day - 1 && row.generation === s.generation &&
    row.speaker === person(s, row.npc)?.name);

  // Prefer a personal exchange even if the two of you then discussed work.
  // Pick the receipt before checking today's availability. Answering the
  // letter shouldn't cause another one to appear in its place.
  const visit = yesterday.find(row => row.title === visitFor(s, row.npc)?.title);
  const receipt = visit || yesterday.find(row =>
    row.npc === 'mara' && row.title === 'Seven sacks' || row.npc === 'nell' && row.title === 'The last sowing');
  if (!receipt) return null;
  const { npc, speaker: name } = receipt, tie = s.ties[npc];
  if (s.memorial?.[npc] || gone(w, npc) || unavailable(w, npc) || wakeAt(w, npc) || w.postTraffic?.[npc]?.point) return null;

  let note;
  if (visit) {
    if (tie?.state !== 'known' || tie.day !== visit.day) return null;
    const [subject, ...answers] = again[npc === 'mara' ? s.opening : npc];
    note = [subject, answers[tie.first]];
  } else {
    if (tie) return null;
    note = npc === 'mara' ? salvage[s.opening] : mill[s.decisions.measure];
  }
  if (!note?.[1] || !personal(s, { day: w.day }, npc)?.choices.length) return null;
  return { npc, name, day: w.day, subject: note[0], body: note[1] + postscript(w), site: person(s, npc).site };
}
