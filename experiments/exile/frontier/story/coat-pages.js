// Each holder knows the marks made before they took the keys. A later
// deposit can close the account without changing the old answer.
import { passenger, shiftLine } from './coat.js';
import { quote } from './coat-post.js';

function handover(s) {
  const a = s.coat.loan;
  if (!a) return '';
  const paid = a.paid.filter(q => q.generation === 1);
  const left = 2 - paid.reduce((n, q) => n + q.count, 0);
  if (left) return '“When I gave you the keys, I still owed ' + left + ' wool.”';
  return paid.at(-1).day === a.day ? '“The day I took it.”' : '“Later. You can see the second date.”';
}

export function chest(w, p) {
  const s = p.story, loan = s.coat.loan;
  const opening = s.generation > 2 ? 'In the family book a sleeve lies flat between two pages.' :
    s.legacy.family ? 'The sleeve has a loop you could reach long before you could reach the latch.' :
    s.age === 42 ? 'You know that crooked stitch. Your teacher made you pick out better ones.' :
    'The keys came tied to an old sleeve. The rent book says nothing about it.';
  const choice = quote(w, p, 'home', 'ask', [loan?.result || ''], loan ? 'Did you put the wool back?' : 'Lift the lining',
    loan ? 'Read the first holder’s answer. Keep your supplies.' : 'See why they left the pocket open.');
  return { text: opening, sleeve: 'loop', choices: [choice] };
}

export function answerAtHome(w, p) {
  const s = p.story, a = s.coat.loan;
  const past = s.generation > 2;
  const reply = a ? (past ? 'At the first transfer, ' : '') + handover(s) : '';
  const line = past ? 'On the next page two fingers slip through the lining.' :
    s.age === 42 ? 'For once your teacher needs you to hold the cloth steady.' :
    'You hold the sleeve steady. A small handprint shows through the lining.';
  return [reply, line, shiftLine(w, a)].filter(Boolean).join(' ');
}

export function landing(w, p, npc) {
  const reverse = passenger(w, p);
  const account = reverse ? 'A passenger wrote, “I was too small to see over the gunwale. Every time I pulled twice, the ferryman said my name.” ' : '';
  const add = (key, label, detail) => quote(w, p, npc, key, [Number(reverse)], label, detail);
  if (npc === 'home') return { sleeve: 'loop', text: account + 'The ferry rail is quiet. The old sleeve fits over a peg on the chest.',
    choices: [add('peg', 'Try the loop on the peg', 'Follow the marks in the lining.')] };
  return {
    sleeve: 'loop',
    text: reverse ? account + '“I’ll row. Slip two fingers through my pocket. You can let go when you like.”' :
      '“May I take your hand? I want to show you what the passenger did.”',
    choices: [
      add('hand', reverse ? 'Hold the pocket' : 'Offer your hand', 'Try it together. You can let go.'),
      add('watch', 'Watch from the rail', 'Use the post instead.'),
    ],
  };
}

export function pulls(w, p, method) {
  const start = method === 'peg' ? 'You pull twice. The cloth stays on the peg.' :
    method === 'watch' ? 'Two fingers through the cloth. The sleeve pulls tight against the post, twice.' :
    passenger(w, p) ? 'You pull twice. The sleeve gives a little under your fingers.' :
    'A warm hand guides yours through the gap, then lets go. You feel two pulls.';
  return start + ' A passenger can hold on with eyes shut. The rower still has both hands for the oars.';
}

export function fire(w, p, npc) {
  const reverse = passenger(w, p);
  const account = reverse ? ' In the passenger’s hand below it, “I tried to shout through the smoke. No voice came out. Then I remembered the ferryman.”' : '';
  const option = (key, label, detail) => quote(w, p, npc, key, [Number(reverse)], label, detail);
  if (npc === 'home' || p.story.generation > 3) return {
    text: 'The mill fire, in a cook’s hand. “Six of us ran for the gate. I got outside and counted five.”' + account + ' A sleeve lies folded in the page.',
    sleeve: 'ash', choices: [option('peg', 'Turn out the pocket', 'Read what happened next.')],
  };
  const wear = option('wear', 'Put on the sleeve', 'Read the account from the cook’s place at the front.');
  const follow = option('follow', 'Take the other end', 'Read the account from the place behind the cook.');
  return {
    sleeve: 'ash',
    text: 'The cook wrote about a fire at the mill. “Six of us ran for the gate. I got outside and counted five.”' + account + ' The sleeve has flour on one side and soot on the other.',
    choices: reverse ? [follow, wear] : [wear, follow],
  };
}

export function count(side) {
  return side === 'peg' ? 'Two soot marks inside the pocket. The cook wrote one more word. “Six.”' :
    side === 'follow' ? 'You pull twice. The arm in the sleeve goes still. A thumb presses back. “Six.”' :
    '“I turned back towards the smoke.” Two pulls at your elbow. A hand is still in your pocket. “Six.”';
}
