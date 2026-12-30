import { legacyRank } from './letters.js';
import { cast, person, SITES, successor, YEARS } from './people.js';
import { canInvite, closeTable, postTie, recollection, tableCard } from './table.js';
import { option, topic } from './scenes.js';
import { storyText } from './flood.js';

// A conversation has a consequence, not a price. Money, levels, gifts and civic rank
// have no bearing on whether anyone wants to court or marry.
const visits = {
  mara: {
    title: 'The empty seat',
    line: 'Your father carried my mother across the ford. I keep an empty seat for anyone stranded on the road. A man offered a week’s wages for it and promised to stand if someone else needed it. What do you think?',
    answers: [
      ['Take him at his word', 'I did. Had to tell him to stand three times before he got up.'],
      ['Keep the seat open', 'Tried that once. My mother gave him my seat.'],
    ],
    again: [
      'That man came back with a folding stool. I’m painting a sign for the seat. What should I put?',
      'Mother stitched a cushion for the seat. I’m painting a sign to go with it. What should I put?',
    ],
    options: [
      ['“Going home? Climb up.”', 'Lovely. That’s going on the side too.'],
      ['“Ask the driver.”', 'You’ve never heard me when a wheel sticks, have you?'],
    ],
    memory: [
      'Mara paints “Going home? Climb up.” on the cart. The first passenger is her mother.',
      'Mara’s sign says “Ask the driver.” When you come by she just pats the seat.',
    ],
  },
  ivo: {
    title: 'Past the bend',
    line: 'My father sailed to the coast once and brought back a bucket of salt water to prove it. Some days I want to take a boat along the same route.',
    answers: [
      ['“I could mind the ferry.”', 'You’d be good at it. You don’t fill a silence just because it’s there.'],
      ['“I’d miss this place too much.”', 'There’s the trouble. I miss the sea and I’ve never seen it.'],
    ],
    again: 'Did I tell you what he did with that bucket? Made soup. I still think about leaving sometimes.',
    options: [
      ['“Keep a few months free each year.”', 'I was hoping you’d say that. I want a home I can keep coming back to.'],
      ['“I want to settle in one place.”', 'Then I’ll write to you. I already know the first sentence.'],
    ],
    memory: 'He saves the first seat in his boat for you. Every crossing begins with a minute of quiet.',
    yes: 'Yes. Come walk the bank with me. We can see how far we get before the first boat calls.',
    no: 'I want to travel half the year. You want someone who stays. I’d rather keep your friendship.',
    proposal: 'I’m still going to sea when I can. I’d like to come home to you. Will you marry me?',
    vow: 'You promise each other a place at home and time away. He sends for two cups of river water to toast with.',
    home: 'There’s a tide chart on the kitchen wall. A new coast appears every time he comes home.',
  },
  nell: {
    title: 'The tilted loaf',
    line: 'You’re the first person today who hasn’t asked for the straightest loaf. Tell me the truth. Is that one leaning?',
    answers: [
      ['Turn the board round', 'Oh, now it’s leaning the other way. You’re no help at all.'],
      ['“It’s trying to get out.”', 'Sensible loaf. I’ve been in here since four.'],
    ],
    again: 'The guild wants a single name over the door. If I married, they’d give my partner half my mill. I spent twelve years buying it.',
    options: [
      ['“Your mill. Your name.”', 'Good. I’ve only carved four letters.'],
      ['“I’d prefer to share everything.”', 'I’d share the house. The mill stays mine. We can disagree over a loaf.'],
    ],
    memory: 'She bakes one crooked loaf on purpose now. You know which shelf to look on.',
    yes: 'Yes. Meet me where the mill wheel is loud enough that my aunt can’t hear us.',
    no: 'You want one purse and one set of keys. I’ve worked too long for my own. Let’s stay friends.',
    proposal: 'I’ll keep my mill and my name. Will you marry me? I’d hang both our names over the house.',
    vow: 'She carves the sign herself. The letters lean a little. Both of you agree to leave them that way.',
    home: 'You find a warm loaf wrapped in a cloth by your boots. The key to the mill stays on her belt.',
  },
  tam: {
    title: 'The apprentice',
    line: 'My apprentice made a nail that looks just like a duck. Now he wants it back out of the wall.',
    answers: [
      ['Pry it out', 'Look at him run. That’s a whole morning of work gone straight to his mother.'],
      ['Show him how to make another', 'Now we have six. A perfectly good roof and six ducks.'],
    ],
    again: 'I bent the hinge on a door I’ve been making for a month. My apprentice left me one of his little iron ducks.',
    options: [
      ['Set the little duck on the sill', 'There. I can see it from my anvil.'],
      ['Ask him what went wrong', 'I rushed the last turn. I usually do. Come on, I’ll show you.'],
    ],
    memory: 'A little iron duck now stands over the door. The smith lets you work at his bench.',
  },
  sefa: {
    title: 'A letter in green ink',
    line: 'For years I wrote letters for people who couldn’t. Today I sat down to write one for myself. I couldn’t get past “Dear”.',
    answers: [
      ['“Who do you miss?”', 'My sister. She’s angry with me. She was right to be.'],
      ['“What do you want her to know?”', 'That I kept her green ribbon. She thinks I threw it away.'],
    ],
    again: 'My sister wrote back. Three pages. Mostly about her turnips. There’s one line I can’t make out.',
    options: [
      ['Read it by the window', '“I set two places.” She wants me to come.'],
      ['Offer to carry a reply', 'Here. If I seal it now I can’t cross anything else out.'],
    ],
    memory: 'She brings two pens to the gate. You write your letters together.',
  },
  varric: {
    title: 'Half a pear',
    line: 'Do you remember the old pear tree? You’d climb high enough to shake the best ones down. I said they were all rotten.',
    answers: [
      ['“I saw the juice on your chin.”', 'I used to wonder. You still went up there every time.'],
      ['“You left me one once.”', 'One wasn’t enough. I know that now.'],
    ],
    again: 'There’s fruit on the tree again. I’ve had a basket up here all morning. I don’t know what I expect you to say.',
    options: [
      ['Cut one in half', 'You take the first bite. I can wait.'],
      ['“I still need time.”', 'I’ll leave them on the step. Take what you like.'],
    ],
    memory: 'Your brother leaves a basket on the step each autumn. He waits for you to invite him in.',
  },
  oda: {
    title: 'A flock of kings',
    line: 'My newest lamb has blue wool tied round one ear. I name them after important people so I can keep track. What shall I call her?',
    answers: [
      ['“The magistrate.”', 'She does have that look about her. Dismount and stand still by the cottage. She’ll inspect your sleeves.'],
      ['Offer your own name', 'You’ll hear me shout it at all hours. Stand still by the cottage and she’ll come for your sleeve. Horses scare her.'],
    ],
    again: 'That lamb you named has learned to lift a latch. I’ve found her in the kitchen twice.',
    options: [
      ['Move the latch up', 'Now she’ll have to stand on a bucket. I give her a week.'],
      ['Shut the kitchen door', 'That’s the other thing she’s learned.'],
    ],
    memory: 'She leaves the gate on the catch when she sees you coming. You know which lamb to watch.',
  },
  ren: {
    title: 'The last lamp',
    line: 'I ask people to leave a lamp outside when they need me. Tonight someone left one by my own door.',
    answers: [
      ['“Did you go in?”', 'I sat on the step. I think that counts.'],
      ['“Maybe they wanted you to rest.”', 'My neighbour. I caught her coming back with a second lamp.'],
    ],
    again: 'I’ve promised them one evening at home every week. No knocks, no late boats. Would you help me keep it?',
    options: [
      ['“I’ll send the next call to your relief.”', 'Thank you. I like the thought of getting to the end of a book.'],
      ['“I’d still want to answer the door.”', 'I used to say that. Then I got too tired to remember what people told me.'],
    ],
    memory: 'Every week he brings you a finished book. A pressed leaf marks his favourite page.',
    yes: 'I’d like that. I have a whole evening free and I’m trying not to fill it with errands.',
    no: 'I like you. I need someone who’ll let me leave a knock unanswered. I’d like us to stay friends.',
    proposal: 'I want a life together, and an evening a week just for us. Will you marry me?',
    vow: 'Two neighbours take his rounds. You marry under the willows and walk home before the lamps are lit.',
    home: 'One evening each week the lamps stay dark. You take turns reading aloud by the fire.',
  },
};

// The finder owes the old king a journey. Where that memory goes depends
// on what stayed at Greywood. This belongs to Mara, never to her successors.
const keepsakes = {
  grain: {
    title: 'A handful of barley',
    line: 'Still finding barley in my cap. Your father carried my mother across the ford. I want to sow a handful for him. Where?',
    answers: [
      ['“Beside the road to the mill.”', 'He liked that road. Knew every driver by the marks on the hubs.'],
      ['“Up above the ford.”', 'Good. Mother can see the bank from her seat on the cart.'],
    ],
    again: [
      'I’ve sown it by the road. Mother’s painting a little board so nobody lets the horses graze there. What should we put on it?',
      'I’ve sown it on the high bank. Mother wants a board there so folk know why. What should go on it?',
    ],
    options: [
      ['“For my father.”', 'I’ll leave space for your hand below it.'],
      ['“Just the gull.”', 'Mother draws a fine gull. Always puts a fish in its mouth.'],
    ],
    memory: [
      'Mara pulls a weed from the little patch of barley. You can still read “For my father.”',
      'A painted gull guards the barley. A trout hangs from its beak.',
    ],
  },
  case: {
    title: 'The gull in the wax',
    line: 'The gull on your father’s seal has its beak open. A gull followed your father across the ford once. He carried my mother on his back and a crust between his teeth.',
    answers: [
      ['“Where was he taking her?”', 'Home. She’d broken a leg and the ferry was on the wrong bank.'],
      ['“Who got the crust?”', 'The gull. Mother said it took a bit of his lip too.'],
    ],
    again: [
      'Mother showed me the scar on her leg. She wants me to write the story down. Did your father ever tell you?',
      'Mother insists the king laughed with his mouth full of blood. She wants me to write that down. Did your father tell you the story?',
    ],
    options: [
      ['“He left out the crust.”', 'I’ll put it back in. Hard to tell that story without the gull.'],
      ['“He never told me.”', 'Let me get a second sheet. You ought to have a copy.'],
    ],
    memory: [
      'Mara reads the account aloud. This time the gull gets its crust.',
      'Mara puts a copy of her mother’s account in your hands. It begins with a broken leg.',
    ],
  },
};

// Once the two visits are over, a friend still has things to say. Season,
// finished works and the particular job they agreed to cover are real facts.
// No new errands, payments or invitations come from these visits.
const moments = {
  mara: {
    spring: 'If you see a green shoot in the road, pull it out. Half my barley is coming up between the wheel ruts.',
    summer: 'I hang the washing on the cart in summer. A shirt dries by the time I reach the first turn.',
    autumn: 'The carts fill up in autumn. Last year Mother walked my dinner up to the next stop because there wasn’t room beside me.',
    winter: 'I line the cart seat with straw in winter. A mouse found its way in one year, and I let it stay.',
    ordinary: 'I keep a brush by the cart seat. Mother says I get dust on every chair.',
    help: 'I’ve kept a day free for that assembly run. Send word if you need a driver.',
    work: 'bridge', built: 'I counted the boards on the new bridge by the bumps. Missed the last few. I was busy holding my hat.',
  },
  ivo: {
    spring: 'In spring, willow pollen gathers in a yellow line across the river. I watch it move downstream while I wait for passengers.',
    summer: 'Some summer evenings I take families fishing after dark. The children spend more time catching fireflies than watching their lines.',
    autumn: 'In autumn the leaves collect where the currents meet. Some go round and round before the river takes them.',
    winter: 'I scrape the ice off the boat boards before the first crossing on winter mornings.',
    ordinary: 'A heron nested near the ferry last year. It took my bait often enough that I started setting some aside.',
    help: 'I can spare a crew for an assembly case. They’ve sounded the channel you showed me.',
    work: 'boat', built: 'That extra boat means I can get a hull out of the water to check the seams before somebody gets wet.',
  },
  nell: {
    spring: 'I opened the top window this morning. The first swallow came in, went twice round the wheel and went out again.',
    summer: 'In summer the dough rises so quickly I have to check it before I’ve even cleaned the board.',
    autumn: 'I like the first flour from the new grain. It comes off the stones warm enough to make you stop and put your hand in it.',
    winter: 'I’ve put the dough in bed under my good quilt. It’s the only place it’ll rise.',
    ordinary: 'A mouse found the flour shelf last week. I followed the trail straight back to its hole.',
    help: 'I still have a bag on the dry shelf. Enough to feed a crew if you have a case to settle.',
    work: 'granary', built: 'The new granary has a good floor. I put a sheet of paper down there overnight. Dry as a bone.',
  },
  tam: {
    spring: 'When spring starts, every plough seems to need a repair at once. I tell the farmers to take a number.',
    summer: 'In summer I open the forge window before anyone else arrives. The first person through gets the bench beside it.',
    autumn: 'I sharpen shears every autumn. I know most shepherds by the way they wear an edge.',
    winter: 'The men from the yard come in to warm their hands. Half of them bring a perfectly good nail as an excuse.',
    ordinary: 'The first horseshoe I made was so uneven my master hung it over the door. He said nobody would mistake it for his work.',
    help: 'I set a few good fittings aside after you showed me that hinge. Say when the assembly needs them.',
    work: 'forge', built: 'At the new forge two of us can turn a long bar without hitting the wall. A luxury.',
  },
  sefa: {
    spring: 'I’ve started a fresh column for people returning to the valley. It’s nearly full.',
    summer: 'In summer I move my chair around the gate to follow the shade.',
    autumn: 'A driver paid his toll in apples once. My book smelled of them for a week.',
    winter: 'I keep one ink pot under my coat and one on the table in winter. I swap them before the ink freezes.',
    ordinary: 'I once wrote down two travellers with the same name. They spelled it three different ways between them.',
    help: 'I’ve got the road on my map. I can get a clerk to a hearing if you need one.',
    work: 'tower', built: 'The watch sent the names down from the tower this morning. I had the book ready before the carts came in.',
  },
  varric: {
    spring: 'A robin came through the big doors last spring. The councillors carried on talking while the cook tried to catch it.',
    summer: 'I move meetings into the stone hall in summer. On a hot day I have more visitors than I know what to do with.',
    autumn: 'Our cook counts the pears when they come through the door, then again in the kitchen. She hasn’t forgotten what I was like as a boy.',
    winter: 'We hold winter meetings in the little room. The big hall is too cold to sit still in.',
    ordinary: 'You can tell how a meeting went by how quickly they come down the stairs.',
    help: 'The watch knows where to put a beacon now. I can let an extra hand go when the assembly calls.',
    work: 'tower', built: 'I can see the tower from here. A little before dawn a light goes out and another one comes on.',
  },
  oda: {
    spring: 'One spring two of my ewes decided the same lamb belonged to them. The lamb never went hungry.',
    summer: 'On hot days my flock crowds under a tree. They move whenever the shade does.',
    autumn: 'A ewe came in with berries caught in her fleece. I spent an hour picking them out.',
    winter: 'When snow comes, I count the flock twice before I go in. It’s easy to miss one standing behind the others.',
    ordinary: 'My old dog used to pretend to sleep by the gate. Say the word and both ears came up.',
    help: 'The flock has a place out of the wind now. I can leave them for a shift if the assembly needs me.',
    work: 'house', built: 'A good house needs a chimney that draws. I hope the new one does.',
  },
  ren: {
    spring: 'In spring the reeds grow so high around my boat that I sometimes have to search for it from the bank.',
    summer: 'In summer I tell my patients to sit at the end of the landing when they can. There’s usually a breeze there.',
    autumn: 'Once the willow leaves fall, it’s easier to find a boat tied up in the reeds.',
    winter: 'When the marsh freezes, I follow the white posts. Thin ice can look just as safe as the thick stuff.',
    ordinary: 'You can sit a while. Nobody has to be ill to sit here.',
    help: 'There’s someone to take the rounds now. I can come to a hearing if you need another pair of hands.',
    work: 'clinic', built: 'The clinic has a window low enough to see the river from bed. Somebody thought about that.',
  },
};

function later(c, id, t, usual) {
  if (c.day <= t.day) return usual;
  const row = moments[id];
  const season = String(c.season).toLowerCase();
  const lines = [usual];
  if (['spring', 'summer', 'autumn', 'winter'].includes(season)) lines.push(row[season]);
  lines.push(row.ordinary);
  if (c.built[row.work]) lines.push(row.built);
  if (t.help) lines.push(row.help);
  return lines[(c.day - t.day) % lines.length];
}

// Public works and exploration are alternatives. A friend will help at the
// assembly even after either person rules out romance. Each favour happens once.
const errands = {
  mara: ['A return load', 'Visit Long Quay or trade twice', 'The carters have a load going out and no cargo for the journey home. Can you help me find a return load?',
    'Mark the return route', 'The carter marks a date in her book. “I’ll take the next assembly run myself.”',
    c => seen(c, 'harbour') || c.stats.trade >= 2],
  ivo: ['A safe channel', 'Visit King’s Ford or fish three times', 'I need a channel deep enough for a full load and clear of logs. Can you show me one?',
    'Draw the safe channel', 'He sends a boat to sound the channel. A spare crew is available when you need one.',
    c => seen(c, 'falls') || c.stats.fish >= 3],
  nell: ['The dry shelf', 'Gather four times or raise a granary', 'I want somewhere to keep a bag of flour for people who come in late.',
    'Find a dry shelf', 'She sets aside a bag for late arrivals and another for days you need a hand.',
    c => c.stats.harvest >= 4 || c.built.granary],
  tam: ['A hinge that lasts', 'Visit Eastwatch or craft twice', 'The hinges at Eastwatch have been turning for a hundred years. Have you seen how they fit?',
    'Show the smith a fitting', 'He turns your sketch over twice. “I’ll do a job for you in return.”',
    c => seen(c, 'ruins') || c.stats.craft >= 2],
  sefa: ['A missing road', 'Visit Fox Hollow or explore five places', 'The old map leaves out half the roads. Can you show me where the stone road dips?',
    'Fill in the missing road', 'She traces the road in green. The next hearing can reach the families that live there.',
    c => seen(c, 'hollow') || c.stats.explore >= 5],
  varric: ['The high beacon', 'Visit Greyspine or raise a tower', 'Some nights the watch can see all the way to the snow line. I need a way to signal back.',
    'Mark a beacon site', 'The watch agrees to take a turn on the road when the assembly meets.',
    c => seen(c, 'summit') || c.built.tower],
  oda: ['A shelter for the flock', 'Visit Darkwood or build a house', 'The flock needs shelter from the north wind. Is there a stand of trees or a roof where we could bring them?',
    'Point out a shelter', 'She offers to lend you a hand once the flock is in for the night.',
    c => seen(c, 'woods') || c.built.house],
  ren: ['A second pair of hands', 'Make a rescue or build a clinic', 'I need someone to cover my rounds inland when I take a rest. Could you help me find the right person?',
    'Organise a relief watch', 'He writes you into the rota. He’ll come to the assembly if you need help.',
    c => c.stats.rescue || c.built.clinic],
};

function seen(c, place) {
  return c.visited.includes(place) || c.finds.includes(place);
}

export function favour(s, c, id) {
  const tie = postTie(s, id);
  if (!tie || tie.state === 'known' || tie.help) return null;
  const [title, goal, text, label, message, ready] = errands[id];
  return topic('favour', 'help', id, 'Lend a hand', title, text, [
    option('help', label, goal + '. Your friend can cover one task in an ordinary assembly case.', message, {
      disabled: ready(c) ? '' : goal + '.', xp: 2, apply: a => { postTie(a, id).help = true; },
    }),
  ]);
}

const relations = {
  known: 'Acquaintance', friend: 'Friend', declined: 'Friend', closed: 'Friend',
  courting: 'Courting', married: 'Married', widowed: 'Late spouse', parted: 'Separated',
};

export function kin(s, id) {
  // The keep is a family post. Never offer it, even when a new steward takes over.
  return id === 'varric' || s.kin.includes(id);
}

const line = (text, answer) => Array.isArray(text) ? text[answer] : text;
export const visitFor = (s, id) => s.generation !== 1 ? successor(s, id) :
  id === 'mara' && Object.hasOwn(keepsakes, s.opening) ? keepsakes[s.opening] : visits[id];

// Both visits have the same title. Match the saved second reply before
// attaching its memory, even if the friendship has since changed.
export function visitMemory(s, entry) {
  const answer = s.ties[entry.npc]?.answer;
  if (entry.generation !== s.generation || answer === undefined) return '';
  const v = visitFor(s, entry.npc);
  if (entry.title !== v.title || entry.text !== v.options[answer][1]) return '';
  // “Keep it a friendship” records the memory itself as a later reply.
  const memory = line(v.memory, answer);
  return s.history.some(row => row.generation === entry.generation && row.npc === entry.npc && row.text === memory) ? '' : memory;
}

function eligible(s, p) {
  return Number.isSafeInteger(s.age) && s.age >= 18 && p.age >= 18 && !kin(s, p.id)
    && !s.partner && (!s.court || s.court === p.id) && visitFor(s, p.id)?.proposal;
}

function recordVisit(s, p, value) {
  Object.defineProperty(s.ties, p.id, { value, enumerable: true, writable: true, configurable: true });
}

function setRelation(s, id, day, state) {
  const tie = postTie(s, id);
  tie.state = state;
  tie.day = day;
}

function close(s, id, day, state) {
  setRelation(s, id, day, state);
  s.court = null;
  s.partner = null;
}

// Keep a nomination both parents made, but withdraw a pending signature.
// No appointment after this point can claim the deceased person's consent.
export function bereave(s, id, day) {
  const pending = s.invitations?.[id];
  if (pending && pending.choice === undefined) delete s.invitations[id];
  const expired = closeTable(s, id);
  if (s.court !== id && s.partner !== id) {
    if (expired || s.table?.post === id && s.handover) {
      s.handover = false;
      if (s.heir) delete s.heir.keepsake;
      s.turn++;
    }
    return;
  }
  const married = s.partner === id, name = person(s, id).name;
  close(s, id, day, married ? 'widowed' : 'closed');
  const joint = married && s.heir?.family;
  if (joint) s.heir.parent = id;
  s.handover = false;
  if (s.heir) delete s.heir.keepsake;
  s.turn++;
  s.day = day;
  s.history.unshift({ npc: 'home', generation: s.generation, day, title: 'In memory of ' + name, speaker: 'Household',
    text: name + ' died on day ' + day + '. ' + (joint ?
      'You both named ' + s.heir.name + '. The offer stands. Review it at the chest when you’re ready.' :
      married ? 'You keep the house and everything in it.' : 'You had been courting.') });
  if (s.history.length > 24) s.history.length = 24;
}

export function personal(s, c, id) {
  const p = person(s, id);
  if (!p) return null;
  const isBrother = id === 'varric' && s.generation === 1;
  if (isBrother && !s.endings.crown || id === 'sefa' && s.generation === 1 && !s.decisions.testimony) return null;
  const v = visitFor(s, id);
  const t = postTie(s, id), name = p.name, day = c.day;
  const scene = (stage, title, text, choices = []) => topic('personal', stage, id, 'Personal', title, text, choices);
  if (!t) return scene('meet', v.title, recollection(s, id) + v.line, v.answers.map(([label, reply], i) =>
    option(String(i), label, '', reply, { xp: 0, apply: a => recordVisit(a, p, { state: 'known', day, first: i }) })));
  if (t.state === 'known') {
    if (day <= t.day) return scene('later', v.title, storyText(v.answers[t.first][1]) + ' Come by another day.');
    return scene('friend', v.title, line(v.again, t.first), v.options.map(([label, reply], i) =>
      option(String(i), label, '', reply, { xp: 0, apply: a => recordVisit(a, p, { ...t, state: 'friend', answer: i, day }) })));
  }
  const memory = line(v.memory, t.answer);
  const interested = t.answer === (v.answer ?? 0);
  if (t.state === 'friend' && eligible(s, p)) return scene('ask', 'A quiet moment',
    memory + ' Would you like to ask about courtship?', [
      option('ask', 'Ask ' + name + ' to court', 'They may decline. Their answer is final.',
        interested ? v.yes : v.no, { xp: 0, apply: a => {
          setRelation(a, id, day, interested ? 'courting' : 'declined');
          if (interested) a.court = id;
        } }),
      option('friends', 'Keep it a friendship', 'You won’t court ' + name + ' later.',
        memory, { xp: 0, apply: a => setRelation(a, id, day, 'closed') }),
    ]);
  if (t.state === 'courting' && s.court === id && eligible(s, p)) {
    if (day <= t.day) return scene('date', 'An evening together', v.yes + ' Let’s talk again another day.');
    return scene('proposal', 'A proposal', v.proposal, [
      option('yes', 'Yes, marry ' + name, 'You each keep your own work and property.',
        v.vow, { xp: 0, disabled: s.heir?.parent ? 'Reopen the family nomination at the household chest first.' : '', apply: a => { close(a, id, day, 'married'); a.partner = id; } }),
      option('no', 'Stay friends', 'End the courtship. No more proposals from ' + name + '.',
        '“Thank you for telling me.” You agree to stay friends.', { xp: 0, apply: a => close(a, id, day, 'closed') }),
    ]);
  }
  if (t.state === 'married') return scene('partners', 'Home together', later(c, id, t, v.home));
  return scene('memory', t.state === 'parted' ? 'Separate homes' : v.title,
    t.state === 'parted' ? later(c, id, t, name + ' keeps working here. You have agreed to live apart.') :
      t.state === 'declined' && day === t.day ? v.no : later(c, id, t, memory));
}

export function relationship(s, c) {
  const id = s.partner || s.court;
  if (!id) return null;
  const spouse = Boolean(s.partner), p = person(s, id);
  const v = visitFor(s, id), name = p.name;
  return topic('relationship', spouse ? 'separate' : 'withdraw', 'home', name, name + ' and you',
    spouse ? v.home : 'You’re courting ' + name + '. Either of you can end it.',
    [option('leave', spouse ? 'Part by agreement' : 'End the courtship',
      (s.heir?.family && !s.heir.parent ? 'This cancels the family nomination. ' : 'Keep your property. ') + 'No more proposals from ' + name + '.',
      'You and ' + name + ' agree to live separately. You still work together in the valley.', { xp: 0, apply: a => {
        close(a, id, c.day, spouse ? 'parted' : 'closed');
        if (a.heir?.family && !a.heir.parent) { a.heir = null; a.handover = false; }
      } })]);
}

function hint(s, p, t) {
  if (!s.opening) return 'Talk to Mara about the wreck first.';
  if (s.generation === 1) {
    if (p.id === 'varric' && !s.endings.crown) return 'Settle the charge at Stonemere Keep before you speak as family.';
    if (p.id === 'sefa' && !s.decisions.testimony) return 'Help Safiye get past the guards at Toll Fort first.';
  }
  if (!t) return 'Choose Personal at ' + SITES[p.site] + '. Visit on a second day to become friends.';
  if (t.state === 'known') return 'Come back on day ' + (t.day + 1) + ' or later for a second conversation.';
  const aid = t.help ? 'Can cover one council task.' + (canInvite(s,p.id) ? ' Ask about the Long table.' : '') :
    errands[p.id][1] + ', then offer to help.';
  if (t.state === 'courting') return 'Talk together on day ' + (t.day + 1) + ' or later to decide about marriage. ' + aid;
  if (t.state === 'married') return 'You each keep your work and property. ' + aid;
  if (t.state === 'declined' || t.state === 'closed') return 'You’ve agreed to stay friends. ' + aid;
  if (t.state === 'friend' && eligible(s, p)) return 'You can ask about courtship in Personal. ' + aid;
  return aid;
}

export function family(s) {
  return {
    generation: s.generation, years: (s.generation - 1) * YEARS, name: s.name, age: s.age,
    partner: person(s, s.partner)?.name || '', court: person(s, s.court)?.name || '',
    heir: s.heir?.name || '',
    legacy: s.legacy?.letter?.answer === 'learn' ? '+1 ' + legacyRank(s.legacy) + ' taught by ' + person(s, s.legacy.letter.npc).name :
      s.legacy ? s.legacy.text + ' from ' + s.legacy.from : '',
    relic: s.relic?.name || '', table: tableCard(s),
    lineage: s.lineage.map(entry => ({ ...entry, ...(entry.table ? { table: { ...entry.table } } : {}) })),
    people: cast(s).map(p => {
      const t = s.ties[p.id];
      const v = visitFor(s, p.id);
      const relation = p.id === 'varric' && s.generation === 1 ? 'Brother' :
        s.kin.includes(p.id) ? 'Family' : relations[t?.state] || 'Neighbour';
      const text = !t ? p.bio : t.state === 'known' ? storyText(v.answers[t.first][1]) :
        t.state === 'married' ? v.home : t.state === 'parted' ? 'You agreed to part.' : line(v.memory, t.answer);
      return { ...p, relation, text, hint: hint(s, p, t), help: Boolean(t?.help) };
    }),
  };
}
