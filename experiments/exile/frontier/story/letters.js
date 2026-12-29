// One letter per transfer. The writer has left the post. The person answering
// at that post is their successor. A reply at home can always close the errand.
import { fnv1a } from '../../../kit/seed.js';
import { person, SITES } from './people.js';
import { ENDINGS, hard, option, topic } from './scenes.js';
import { storyText } from './flood.js';

const records = {
  mara: {
    learn: ['trade', 'Price a return load', 'You draw a step under the seat. On the back the carter writes what each rider paid to get home.'],
    title: 'The low step',
    note: 'I tried riding on the other side of the cart. I can get up on it with a crate. I can’t reach down to pull the crate up after me.',
    answer: 'I’ve watched three people do the same thing. There’s room for a step under the seat.',
    work: ['Cut a foothold in the board', 'A boot fits neatly in the new opening. Nobody has to climb in on their knees.', 'grain'],
    supply: ['wood', 'Fit a folding step', 'The step folds up with a pull on a leather strap. The carter hands you the spare rope.', 'rope'],
    reply: 'You send a drawing of a crate on a cord. The next letter mentions two crates and a very pleased passenger.',
  },
  ivo: {
    learn: ['guard', 'Learn to swim with the current', 'You start upstream of the landing. This time the river brings you to the steps.'],
    title: 'An extra length',
    note: 'I used to jump the gap between the boat and the landing. The gap looks wider from this side of the rail. Would you have a look?',
    answer: 'I can tie up closer if someone moves the lower ring. Or we could lengthen the boarding plank.',
    work: ['Move the mooring ring', 'The little boat comes in close. Even the old dogs can step off without jumping.', 'fish'],
    supply: ['wood', 'Lengthen the boarding plank', 'Every boat on the crossing can use the longer plank. The crew wraps a hot supper for the walk back.', 'meal'],
    reply: 'You draw a clearer map of the shallow landing and put it in the post. Your next visitor comes by boat.',
  },
  nell: {
    learn: ['harvest', 'Learn when to cut barley', 'You bite through a grain of barley. The miller gives you another to try. This one cracks.'],
    title: 'The end of the loaf',
    note: 'For years I kept the ends of the loaves for myself. The very dark ones. I’d like to know where they go these days.',
    answer: 'I save them for broth. I’d be glad to send some round. I’d like to try making a batch with a dark crust all the way round.',
    work: ['Save the two darkest heels', 'The miller puts them in a cloth. There’s a little parcel for you too.', 'bread'],
    supply: ['grain', 'Bake a tray of small dark rolls', 'Every roll has two heels. The miller sends a tray home and sets a bowl of stew aside for you.', 'meal'],
    reply: 'You send the two ends of your next loaf. A note comes back asking you to leave them in a little longer.',
  },
  tam: {
    learn: ['craft', 'Cut a nameplate from scrap', 'You cut around the nail holes and stamp the old name into the strip. The smith fixes it above the anvil.'],
    title: 'The maker’s mark',
    note: 'There’s a stone in the floor by the old anvil. I cut my name in the underside on my first day. I wish I’d cut it on top.',
    answer: 'I’ve tripped on that stone twice. I can lift it with a bar if you hold the other end.',
    work: ['Turn the stone over', 'A crooked name comes to light. Two apprentices bend down to read it.', 'coal'],
    supply: ['stone', 'Add a stone for each new hand', 'A short line of names runs from the anvil to the door. The smith gives you a small iron blank to mark.', 'iron'],
    reply: 'You write the name in the household book. Underneath it you leave space for the next pair of hands.',
  },
  sefa: {
    learn: ['trade', 'Compare prices for a box of pens', 'The clerk adds the cart fee to each offer. You can buy twelve pens here for the price of six from the city.'],
    title: 'The good pen',
    note: 'A clerk once lent me a pen and let me keep it. It was the first good thing I owned. Is there anyone at the gate who could use it now?',
    answer: 'The night clerk uses a worn little quill. I have to go over half the names again in the morning.',
    work: ['Cut the pen to fit the clerk’s hand', 'The names on the next page are clear enough to read from the door.', 'grain'],
    supply: ['wool', 'Wrap a writing kit for the night shift', 'A felt roll holds the pen, a spare nib and a little glass pot. The scribe saves the spare glass for you.', 'glass'],
    reply: 'You ask to keep the pen in the household. Three days later it arrives in a small, well-used box.',
  },
  varric: {
    learn: ['rest', 'Set up a warm waiting room', 'You sit where the visitors sit. Before the first hearing you’ve moved the bench twice.'],
    title: 'An hour in the yard',
    note: 'I used to see the same woman from the window every morning. She would sit on the steps till the gate opened. I never knew what she came for.',
    answer: 'She comes to read the day’s notices. Her house is an hour from here. She can’t see the print unless she gets close.',
    work: ['Copy them out in a larger hand', 'Before the next hearing she reads the whole sheet aloud to the people on the steps.', 'bread'],
    supply: ['wood', 'Mount a board near her house', 'The keeper has the notices sent down with the morning meal. You carry a second portion home.', 'meal'],
    reply: 'You send back a blank page with a single question. The next letter describes a long talk on the steps.',
  },
  oda: {
    learn: ['craft', 'Make a latch from one iron bar', 'You turn the last inch back on itself. The shepherd lifts the latch with one gloved finger.'],
    title: 'The last gate',
    note: 'A lamb could open the last gate with its nose when I worked the hill. I went up to see the flock and couldn’t lift the new latch with both hands.',
    answer: 'The first latch wore out. This one freezes whenever the wind comes from the north.',
    work: ['Ease the pin and oil the latch', 'The bar lifts with one finger. The shepherd makes you try it wearing gloves.', 'wool'],
    supply: ['iron', 'Make a longer handle', 'The handle works even in the frost. You take a warm meal for the walk back.', 'meal'],
    reply: 'You offer to walk up together. The answer comes back with a date and strict instructions about the weather.',
  },
  ren: {
    learn: ['harvest', 'Map the yarrow along the path', 'You mark the bends in the path. At each one you find a patch of yarrow.'],
    title: 'The path through the rushes',
    note: 'I took the old path out for my evening walk. I’ve crossed that bit of marsh a thousand times. Last night I got lost coming home.',
    answer: 'When the new reeds come in you can hardly see the posts. The crews take a lantern now.',
    work: ['Cut a sight line along the posts', 'You can see the next white post from every bend. The boat crew offers you part of the catch.', 'fish'],
    supply: ['wood', 'Raise the markers above the reeds', 'Every boat on the water can see the way back. The healer tucks a little salve into your bag.', 'salve'],
    reply: 'You send a sketch of the high path. A few days later a little bundle of hill flowers arrives on your step.',
  },
};

const posts = { commons: 'nell', seed: 'oda', scales: 'tam', ferries: 'ivo', spans: 'mara',
  reeds: 'ren', assembly: 'sefa', compact: 'varric', reign: 'varric' };

export function leaveLetter(s, years, partner = s.partner, deceased = []) {
  const pick = list => list[fnv1a([s.seed, s.generation, s.household]) % list.length];
  const friends = Object.keys(records).filter(id => !deceased.includes(id) && ['friend', 'declined', 'closed'].includes(s.ties[id]?.state));
  const law = pick(Object.values(s.endings).sort());
  const npc = partner || (friends.length ? pick(friends) : posts[law]);
  const filed = deceased.includes(npc) || !!s.heir?.parent;
  const writer = person(s, npc);
  return { from: writer.name, age: writer.age + (filed ? 0 : years), npc, law, ...(filed ? { filed: true } : {}), friend: friends.includes(npc),
    open: false, carry: false, answer: '' };
}

export function letterOption(s) {
  const letter = s.legacy?.letter;
  if (!letter) return [];
  return [option('letter', (letter.answer ? 'Reread' : 'Read') + ' a letter from ' + letter.from,
    letter.carry ? 'Carrying the note. You can reply from home.' : 'From the previous household.',
    'You open the letter.', { record: false, apply: a => { a.legacy.letter.open = true; } })];
}

function respond(key, label, detail, message, other = {}) {
  return option(key, label, detail, message, { ...other, apply: a => {
    const letter = a.legacy.letter;
    letter.answer = key;
    letter.open = letter.carry = false;
  } });
}

// Keep the original nomination intact. Only this generation's reply
// changes the active rank. Reading the letter again cannot repeat it.
export function legacyRank(prior) {
  return prior.letter?.answer === 'learn' ? records[prior.letter.npc].learn[0] : prior.rank;
}

export function readLetter(s, c, preview) {
  const prior = s.legacy, l = prior?.letter;
  if (!l?.open) return null;
  const { title, note, reply, work, supply } = records[l.npc], post = person(s, l.npc);
  const origin = prior.partner === l.from ?
    (prior.family ? 'Your parents have left the household in your hands.' : l.from + ' and ' + prior.from + ' have handed you the keys.') :
    l.friend ? 'An old friend of ' + prior.from + ' writes.' : 'They remember “' + ENDINGS[l.law].title + '”.';
  const letter = l.from + ', ' + l.age + '. ' + origin + ' “' + note + '” ' + post.name +
    (prior.family && prior.partner === l.from ? ', your cousin, has' : ' has') + ' taken the post at ' + SITES[post.site] + '.';
  const close = option('close', l.answer || l.carry ? 'Back to the book' : 'Read it later', '',
    'You fold the letter and slip it inside the cover.', { record: false, apply: a => { a.legacy.letter.open = false; } });
  if (l.filed || c.deceased.includes(l.npc)) {
    const text = l.filed ? (s.lineage[0].late ? 'Your late parent, ' : '') + l.from + ' wrote this at ' + l.age + '.' :
      l.from + ' wrote this at ' + l.age + '. The post has since closed.';
    const foot = 'You keep the note and your answer together in the household book.';
    return topic('home', 'filedLetter', 'home', 'Household', l.from + ' · ' + title,
      text + ' “' + note + '”' + (l.answer === 'file' ? ' ' + foot : ''), l.answer ? [close] : [
        respond('file', 'Keep a reply in the book', 'Close the errand here.', foot), close,
      ]);
  }
  const [rank, , learned] = records[l.npc].learn;
  const last = { reply, work: work[1], supply: storyText(supply[2]), learn: learned }[l.answer];
  const lesson = !last && !l.carry && preview(s, c, rank);
  return topic('home', 'readLetter', 'home', 'Household', l.from + ' · ' + title,
    last ? letter + ' ' + last : letter, last ? [close] : [
      ...(!l.carry ? [option('carry', 'Take the note to ' + post.name, 'Visit ' + SITES[post.site] + ' or reply from home later.' +
        (lesson ? ' You can trade your inherited rank for +1 ' + rank + ' there.' : ''),
        'The letter goes in your coat. Take it to ' + post.name + '.', { apply: a => {
          a.legacy.letter.open = false;
          a.legacy.letter.carry = true;
        } })] : []),
      respond('reply', 'Send your own answer', 'Close the errand here.', reply),
      close,
    ]);
}

export function letterEntry(s, c) {
  const l = s.legacy?.letter;
  if (!l?.carry) return null;
  if (c.deceased.includes(l.npc)) return { id: 'letter', npc: 'home', site: 'camp', done: false,
    campaign: 'Household', title: records[l.npc].title, text: 'The post has closed. Keep a reply at the household chest.' };
  const { name, site } = person(s, l.npc);
  return { id: 'letter', npc: l.npc, site, done: false, campaign: 'Household', title: records[l.npc].title,
    text: 'Show ' + name + ' the letter from ' + l.from + ', or reply from home.' };
}

export function handLetter(s, c, npc, preview) {
  const l = s.legacy?.letter;
  if (!l?.carry || l.npc !== npc) return null;
  const { title, answer, work, supply, learn } = records[npc];
  const offer = preview(s, c, learn[0]);
  return topic('letter', 'deliverLetter', npc, 'Letter', title, 'A letter from ' + l.from + '. “' + answer + '”', [
    respond('work', work[0], 'Give your time.', work[1], { reward: { [work[2]]: 1 }, xp: 2 }),
    respond('supply', supply[1], 'Leave something for the next person.', supply[2], {
      cost: { [supply[0]]: hard(c) ? 2 : 1 }, reward: { [supply[3]]: 1 }, xp: 2 }),
    ...(offer ? [respond('learn', learn[1], offer.detail, learn[2], { paper: offer.stamp })] : []),
  ]);
}
