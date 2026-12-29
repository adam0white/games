// The Long Table. A friend can make an agreement for their own working life.
// It grants the next holder neither an obligation nor a right to the job.
// Preserve the two generations' decisions in one row of the household book.
import { CAST, person, SITES, YEARS } from './people.js';
import { hard, option, topic } from './scenes.js';
import { storyText } from './flood.js';

// The old hand remembers what the household did together. The new hand
// has a reason to want one set of terms, even if the founder preferred it otherwise.
const rooms = {
  mara: {
    title: 'The seat by the wheel', object: 'a blue ticket', work: 'trade',
    hire: ['Book the seat for paying riders', 'trade'], open: ['Take a passenger home for free', 'rest'],
    ask: 'You found the return load. I can earn enough coming back to fit a seat beside me. Shall we?',
    memory: {
      hire: 'The first man to pay his fare had never been on a cart. He stood up the whole way.',
      open: 'A woman rode home for nothing every week. One morning there was a cushion on my seat.',
    },
    wants: 'open', reason: 'I walked beside that cart for a year. I won’t leave someone in the road for want of a penny.',
    change: 'Sell space under the seat. Leave the seat itself free.',
    scene: 'A little crate of geese goes under the seat. They complain at every rut.',
    alone: 'The carter lets riders pay at the end of the road, if they can.',
    tenant: 'Ada', request: 'I can sell milk on that route. It’ll cover the rent next door.',
    home: 'Ada hangs a little blue ticket beside the milk cans.',
  },
  ivo: {
    title: 'The landing in the fog', object: 'a white oar peg', work: 'fish',
    hire: ['Rent the inner berth to a crew', 'trade'], open: ['Keep it clear for boats in trouble', 'guard'],
    ask: 'You showed me the channel. I’ve room for a landing out of the current. We could lay the boards together.',
    memory: {
      hire: 'The same four sisters paid me every spring. You could hear those four singing all the way up the river.',
      open: 'Three boats came in one night. In the fog the crews took each other’s boots.',
    },
    wants: 'hire', reason: 'I need a crew here in the dark. Give me tenants who can put a boat out in a flood.',
    change: 'Let a fishing crew berth there by day and stand watch at night.',
    scene: 'The first watch sends a bucket of silver fish up to the house.',
    alone: 'The boat crew hires the landing and mends the boards each spring.',
    tenant: 'Edra', request: 'Let me mend the nets here. The crews pay enough for a house.',
    home: 'Edra ties the white peg into a net over her own door.',
  },
  nell: {
    title: 'The low cupboard', object: 'a flour scoop', work: 'harvest',
    hire: ['Rent dry bins to growers', 'harvest'], open: ['Leave out flour after hours', 'rest'],
    ask: 'Remember the dry shelf? I’m putting a cupboard under it. I can keep seed there or put flour out for late hands.',
    memory: {
      hire: 'One tenant used to put a single red bean in every bin. Every spring she counted them back out.',
      open: 'Somebody scratched a line across my scoop. Half for them and half for the next one.',
    },
    wants: 'open', reason: 'I came here hungry once. I could reach that handle even then. The cupboard stays open.',
    change: 'Build a seed drawer over the open shelf. Let the growers fill the scoop.',
    scene: 'The new drawer sticks. A twist of the scoop handle lifts it cleanly.',
    alone: 'The miller leaves a small sack out every evening and puts the key away.',
    tenant: 'Orla', request: 'I know the weights. The money for keeping the bins would pay for a roof.',
    home: 'Orla cuts a little scoop from a chair leg and takes it to work.',
  },
  tam: {
    title: 'The folding bench', object: 'a double hinge', work: 'craft',
    hire: ['Let the bench to toolmakers', 'craft'], open: ['Mend broken gates for free', 'guard'],
    ask: 'The hinge you showed me will hold a whole workbench. We could fold it up at night and eat here.',
    memory: {
      hire: 'The first tenant made scissors. For years we cut bread with them. No one ever asked why.',
      open: 'A farmer brought a gate in the rain. We stopped for soup. His sheep followed him inside.',
    },
    wants: 'hire', reason: 'A free repair still takes coal. Last winter I went cold to pay for it. I need a tenant.',
    change: 'Take rent in coal. Leave one day a week for the gates.',
    scene: 'A new pair of tongs hangs at the bench. The handle is stamped with the day of the free repairs.',
    alone: 'A toolmaker pays rent. Farmers take their gates to the mine and wait their turn.',
    tenant: 'Piet', request: 'There’s an empty cottage up the lane. The owner will take my rent in hinges.',
    home: 'Piet makes two hinges for the cottage door and six to pay the rent.',
  },
  sefa: {
    title: 'The map drawer', object: 'a green road peg', work: 'craft',
    hire: ['Copy routes for merchants', 'trade'], open: ['Teach anyone to draw a map', 'craft'],
    ask: 'You filled in my missing road. Help me set up a desk here. Half the valley still draws that bend wrong.',
    memory: {
      hire: 'A merchant bought six copies. One went to his sister. She used it to get out of a bad house.',
      open: 'A pupil drew a little hand where the road forks. It pointed the right way whoever held the map.',
    },
    wants: 'open', reason: 'Every map we sold ended at a merchant’s door. I want the people past the last shop to learn this.',
    change: 'Give lessons on market day. Let the pupils keep the fees on their first copies.',
    scene: 'A new map goes up at the fort. There are six farms past the last shop.',
    alone: 'The scribe takes the drawer to the gate and gives lessons there.',
    tenant: 'Bea', request: 'I have a steady hand. The clerk says two copies a week will pay for the room over the office.',
    home: 'Bea adds one green dot to the town plan. “There. That’s us.”',
  },
  varric: {
    title: 'A lamp for the pass', object: 'a red lamp glass', work: 'trade',
    hire: ['Rent a room to a night watch', 'guard'], open: ['Open the watch room to travellers', 'rest'],
    ask: 'You found the place for a beacon. Someone still has to light it. Lend me a room on the ridge.',
    memory: {
      hire: 'Our watchman played the pipe. You could tell how far you had to climb by which tune he’d reached.',
      open: 'A passing mason fitted a proper chimney. Never left a name. Just a thumbprint in the mortar.',
    },
    wants: 'hire', reason: 'A guest goes home in clear weather. The pass needs a watch who lives there all year.',
    change: 'Sell provisions on the ridge. Pay a night watch and keep a bed for walkers.',
    scene: 'From the road you can see two windows lit. One goes dark. The other stays bright until dawn.',
    alone: 'A watch takes the room. Travellers follow the lamp down to Greywood.',
    tenant: 'Aksel', request: 'Put me on the ridge watch. They house the lamp keeper and the whole family.',
    home: 'Aksel holds a piece of red glass to the window. One light answers from below.',
  },
  oda: {
    title: 'The windbreak', object: 'a brass sheep bell', work: 'harvest',
    hire: ['Let the shelter for lambing', 'harvest'], open: ['Take in any flock in a storm', 'guard'],
    ask: 'That bit of shelter you found saved six lambs. Will you help me roof it properly?',
    memory: {
      hire: 'The tenants paid us in wool. There was a year when everybody in the house had the same coat.',
      open: 'After the storm two flocks went down the wrong side of the hill. The dogs sorted it out.',
    },
    wants: 'open', reason: 'I saw a ewe lean against the outside wall until the snow covered her back. I won’t lock that gate.',
    change: 'Take rent in fleeces. Keep the outer yard free in rough weather.',
    scene: 'The dogs sleep across the open gate. Each time a lamb comes through they lift their heads.',
    alone: 'The shepherd takes down the gate and carries hay to the shelter.',
    tenant: 'Tess', request: 'I can take in lambs. I’ve found a croft we can afford if I have yard work too.',
    home: 'Tess hangs the smallest bell at the croft and rings it to call everyone in.',
  },
  ren: {
    title: 'A lamp in the window', object: 'a pierced tin shade', work: 'craft',
    hire: ['Let a room to a medicine maker', 'craft'], open: ['Offer a bed to tired carers', 'rest'],
    ask: 'You found help for my rounds. Now I have to find a place for whoever comes off them. Would you share a room by the landing?',
    memory: {
      hire: 'The place smelled of mint for years. Once I smelled mint on a boat in the fog and knew who had come for me.',
      open: 'One fellow slept a full day. Woke up and put his boots on the wrong feet. We let him go back to bed.',
    },
    wants: 'open', reason: 'After a night on the water I can hardly hold a cup. I need a bed here before I see anyone else.',
    change: 'Fit a little stove by the door. Make medicine while the night crew is out.',
    scene: 'At dawn the stove is cold. Wrapped in a towel, one last brick warms the bed.',
    alone: 'The healer keeps a dry bed. Salves come downriver with the morning boat.',
    tenant: 'Frida', request: 'Give me the laundry. The crews will pay our lodging in return for dry linen.',
    home: 'Frida hangs out a line of little tin shades to show where the clean sheets are.',
  },
};

const rank = t => rooms[t.post][t.use][1];
const need = s => hard(s) ? 2 : 1;
const job = (s, r) => ({ fish: 'Fish', trade: 'Trade in person', craft: 'Craft', harvest: 'Gather' })[r.work] +
  (need(s) === 2 ? ' twice' : ' once');
const count = (stats, r) => Math.max(0, (stats[r.work] || 0) - (r.work === 'trade' ? stats.passiveTrade || 0 : 0));
const active = s => s.lineage[0]?.table;
const scene = (npc, stage, title, words, choices = []) => topic('table', stage, npc, 'Long table', title, words, choices);
const hand = (s, g, next = 0) => person({ ...s, generation: g.generation + next }, g.table.post);
const gain = (r, use) => '+1 ' + r[use][1];
const farewell = 'The two households part on good terms.';
const owns = t => t && ['keep', 'share'].includes(t.outcome) && !t.given;

// A tie belongs to this household and one of the eight posts.
export function postTie(s, id) {
  const post = CAST.find(p => p.id === id);
  return post && Object.getOwnPropertyDescriptor(s.ties, post.id)?.value;
}

export function canInvite(s, id) {
  const t = postTie(s, id);
  return !s.table && !active(s) && t?.help && !t.tableClosed && t.state !== 'parted';
}

function found(s, c, id) {
  const r = rooms[id], name = person(s, id).name;
  const sign = (use, cost) => option(use, r[use][0], gain(r, use) + ' until handover. Maximum rank 3. One agreement per household.',
    name + ' sets ' + r.object + ' between you. “Your heir can ask again. Nobody signs for the next one.”', {
      cost, xp: 0,
      apply: a => { a.table = { post: id, use, day: c.day, route: '', mark: 0, outcome: '', given: false }; },
    });
  return scene(id, 'tableFound', r.title, r.ask + ' We’ll each own half. The next holders can choose their own terms.', [
    sign('hire', { wood: 2, rope: 1 }), sign('open', { wood: 1, grain: 2 }),
    option('decline', 'Keep our work separate', 'End this offer. You can still ask another friend.',
      '“Fair enough. My offer to help at the assembly stands.”', { apply: a => { postTie(a, id).tableClosed = true; } }),
  ]);
}

function signed(s) {
  const t = s.table, r = rooms[t.post];
  return scene(t.post, 'tableSigned', r.title,
    '“I still have my half. How are things on your side?” ' + r[t.use][0] + ' · +1 ' + rank(t) + ' until handover.',
    [option('end', 'Give up your half', 'End this agreement permanently. Lose the benefit. No refund.',
      farewell + ' ' + r.alone, { apply: a => { postTie(a, t.post).tableClosed = true; a.table = null; } })]);
}

function end(r) {
  return option('leave', 'Release your share', 'Let the new hand choose. No payment or rank.',
    farewell + ' ' + r.alone, { apply: a => { active(a).outcome = 'leave'; } });
}

function trial(s, c, r, elder, next) {
  return option('joint', 'Ask both to try a shift together', job(s, r) + ' after asking. Give up the six-crown offer. Complete the work to offer both benefits for this generation.',
    elder + ' sets ' + r.object + ' on the table. “I’ll come along.” ' + job(s, r) + ', then meet ' + next + ' at ' + SITES[person(s, active(s).post).site] + '.', {
      apply: a => { active(a).route = 'joint'; active(a).mark = count(c.stats, r); },
    });
}

function hear(s, c) {
  const g = s.lineage[0], t = g.table, r = rooms[t.post], old = hand(s, g), next = hand(s, g, 1);
  const parent = g.family && g.partner === old.name;
  const l = s.legacy.letter;
  const thanks = l.npc !== t.post ? '' : {
    reply: 'I kept your reply. ', work: 'I heard about the work you did. ', supply: 'Thank you for what you sent. ',
  }[l.answer] || '';
  return scene('home', 'tableHear', r.title,
    (parent ? 'Your parent ' : '') + old.name + ', now ' + (old.age + YEARS) + ', has come to supper. “' +
      thanks + r.memory[t.use] + ' ' + g.name + ' and I signed. You and ' + next.name + ' decide what happens now.” ' +
      next.name + ' offers six crowns for your half or a trial shift.', [
      option('private', 'Take the offer to ' + next.name, 'Discuss a sale or renewal in private. Decide there.',
        '“Here, take this.” ' + old.name + ' gives you ' + r.object + '. Ask ' + next.name + ' at ' + SITES[next.site] + ' about the Long table.',
        { apply: a => { active(a).route = 'private'; } }),
      trial(s, c, r, old.name, next.name), end(r),
    ]);
}

function negotiate(s, c) {
  const g = s.lineage[0], t = g.table, r = rooms[t.post], old = hand(s, g), next = hand(s, g, 1);
  const accept = t.use === r.wants, together = t.route === 'joint';
  const done = Math.min(need(s), count(c.stats, r) - t.mark);
  const reply = accept ? 'I’ll keep those terms if you will.' : 'I won’t sign the old terms.';
  const keep = option('keep', 'Keep the original promise', '+1 ' + rank(t) + ' for this generation and the next. Maximum rank 3. No cash.',
    next.name + ' lays ' + r.object + ' on the deed. “We’ll put this in the book, where the next hand can find it.”', {
      disabled: accept ? '' : next.name + ' declined. Money cannot change that.',
      cost: { wood: 1 }, xp: 18, apply: a => { active(a).outcome = 'keep'; },
    });
  const choices = [keep];
  if (together) {
    const label = job(s, r) + ' · ' + done + '/' + need(s);
    choices.push(option('share', 'Agree to the new terms', label + '. ' + gain(r, 'hire') + ' and ' + gain(r, 'open') + ' for this generation. Maximum rank 3.',
      old.name + ' and ' + next.name + ' sign on the same line. ' + r.scene, {
        disabled: done < need(s) ? label + '.' : '',
        xp: 18, apply: a => { active(a).outcome = 'share'; },
      }));
  } else {
    choices.push(option('sell', 'Accept six crowns', 'Sell your share to ' + next.name + '. No household benefit.',
      next.name + ' pays you six crowns and takes the key. ' + r.alone, {
        reward: { coin: 6 }, xp: 12, apply: a => { active(a).outcome = 'sell'; },
      }), trial(s, c, r, old.name, next.name));
  }
  return scene(t.post, together ? 'tableJoint' : 'tableSale', r.title, '“' + r.reason + ' ' + reply + '” ' +
    (together ? old.name + ' has a suggestion. “' + r.change + '”' : 'The old terms · ' + r[t.use][0] + '.'),
    [...choices, end(r)]);
}

function memory(s, g) {
  const t = g.table, r = rooms[t.post], old = hand(s, g), next = hand(s, g, 1);
  const action = {
    keep: next.name + ' kept the promise. ' + r[t.use][0] + '.',
    sell: next.name + ' bought our half. ' + r.alone,
    share: next.name + ' and ' + g.heir + ' agreed to new terms. ' + r.scene,
    leave: g.heir + ' gave up our half to ' + next.name + '. ' + r.alone,
    closed: 'The post closed. Nobody took on the agreement.',
    lapse: 'The agreement ran out. ' + next.name + ' took over. ' + r.alone,
  }[t.outcome];
  return g.name + ' and ' + old.name + ' left us ' + r.object + '. ' + storyText(action) +
    (t.given ? ' ' + g.heir + ' then gave our half to ' + r.tenant + '. ' + r.home : '');
}

function keepsakes(s) {
  const rows = s.lineage.filter(g => g.table?.outcome);
  if (!rows.length) return null;
  return scene('home', 'tableObjects', 'What we kept', rows.map(g => memory(s, g)).join(' '));
}

export function recollection(s, id) {
  const g = s.lineage.find(row => row.table?.post === id);
  if (!g) return '';
  const t = g.table, old = hand(s, g), r = rooms[id];
  if (t.given) return r.home + ' ';
  if (g === s.lineage[0]) {
    if (t.outcome === 'leave' || t.outcome === 'sell') return 'You left me the key. I still have it. ';
    if (t.outcome === 'keep' || t.outcome === 'share') return 'I took ' + old.name + ' a copy of our agreement. ';
    return old.name + ' told me about ' + g.name + '. ';
  }
  return 'I found ' + r.object + ' in a drawer, wrapped in a note from ' + old.name + '. ';
}

export function tableScene(s, c, npc) {
  if (!s.opening) return null;
  const t = active(s);
  if (npc === 'home') {
    if (t && !t.outcome) {
      if (!t.route) return hear(s, c);
      const next = person(s, t.post);
      return scene(npc, 'tableWaiting', rooms[t.post].title,
        'Speak to ' + next.name + ' at ' + SITES[next.site] + ' about the Long table. ' +
        (t.route === 'joint' ? job(s, rooms[t.post]) + ' to try new terms.' : 'The sale is still open.'), [end(rooms[t.post])]);
    }
    return keepsakes(s);
  }
  if (canInvite(s, npc)) return found(s, c, npc);
  if (s.table?.post === npc) return signed(s);
  if (t?.post !== npc) return null;
  if (t.outcome) return scene(npc, 'tableAfter', rooms[npc].title, memory(s, s.lineage[0]));
  if (t.route) return negotiate(s, c);
  return scene(npc, 'tableElder', rooms[npc].title, '“Ask ' + hand(s, s.lineage[0]).name +
    ' about it at home. I’d like you to hear both of us.” Open the Long table at your household chest.');
}

// A signing and a release share a title. Only a retained deed identifies
// which of the two terms the household chose. Both have the same reply.
export function tableTerms(s, entry) {
  const t = !entry || entry.generation === s.generation ? s.table :
    s.lineage.find(g => g.generation === entry.generation)?.table;
  if (!t || entry && (entry.npc !== t.post || entry.day !== t.day || entry.title !== rooms[t.post].title)) return '';
  const r = rooms[t.post];
  return r[t.use][0] + '. ' + gain(r, t.use) + ' until handover.';
}

export function tableCard(s) {
  const card = (id, text, home = false) => ({ title: rooms[id].title, text,
    npc: home ? 'home' : id, site: home ? 'camp' : person(s, id).site });
  if (s.table) {
    const t = s.table;
    return card(t.post, person(s, t.post).name + ' and you · ' + tableTerms(s) + ' Your heir can decide then.');
  }
  const t = active(s);
  if (t && !t.outcome) {
    const old = hand(s, s.lineage[0]), next = person(s, t.post);
    return t.route ? card(t.post, (t.route === 'joint' ? 'A joint shift. ' : 'Hear the price. ') +
      'Speak to ' + next.name + ' about the Long table at ' + SITES[next.site] + '.') :
      card(t.post, old.name + ' has come to supper. Open the Long table at your household chest to hear about ' +
        rooms[t.post].object + '.', true);
  }
  const g = s.lineage.find(row => row.table?.outcome);
  if (g) return card(g.table.post, memory(s, g) + (owns(t) && !s.decisions.tenure && !s.endings.crown ?
    ' You can offer your half to a claimant at the keep hearing.' : ''), true);
  const friend = CAST.find(p => canInvite(s, p.id));
  return friend ? card(friend.id, 'Ask ' + person(s, friend.id).name + ' about the Long table. Any friend you’ve helped can make an offer.') : null;
}

export function tableEntry(s, c) {
  const t = active(s);
  if (!t || t.outcome) return null;
  const card = tableCard(s);
  if (t.route === 'joint') {
    const done = count(c.stats, rooms[t.post]) - t.mark;
    card.text = (done >= need(s) ? 'Shift complete. ' : job(s, rooms[t.post]) + ' · ' + done + '/' + need(s) + '. ') +
      'Speak to ' + person(s, t.post).name + ' at ' + SITES[card.site] + ' about the Long table.';
  }
  return { id: 'table', campaign: 'The Long Table', optional: true, done: false, ...card };
}

// Existing work keeps its promised benefit through this generation.
// A renewal requires the new hand. Never sign for a closed post.
export function closeTable(s, id) {
  const t = active(s);
  if (t?.post !== id || t.outcome) return false;
  t.outcome = 'closed';
  return true;
}

export function tableNotice(s, c) {
  if (s.table && c.deceased.includes(s.table.post)) return ' The post closed. Its agreement ends at handover.';
  if (s.table) return ' ' + person(s, s.table.post).name + ' will ask your heir to consider fresh terms.';
  const t = active(s);
  return t && !t.outcome ? ' The unsigned agreement at the Long table expires. No payment.' : '';
}

export function passTable(s, c) {
  const t = active(s);
  if (t && !t.outcome) t.outcome = 'lapse';
  if (s.table && c.deceased.includes(s.table.post)) s.table.outcome = 'closed';
  const row = s.table ? { table: s.table } : {};
  s.table = null;
  return row;
}

export function tableBenefits(s, ranks) {
  const add = k => { ranks[k] = Math.min(3, ranks[k] + 1); };
  if (s.table) add(rank(s.table));
  const t = active(s);
  if (t?.outcome === 'share' && !t.given) {
    add(rooms[t.post].open[1]);
    add(rooms[t.post].hire[1]);
  }
  // A kept promise leaves a skill for the next generation. The lease itself
  // ends. No later holder inherits debts or owes work.
  for (let i = 0; i < 2; i++) {
    const past = s.lineage[i]?.table;
    if (past?.outcome === 'keep' && !past.given) add(rank(past));
  }
}

// A claim on the same plot can be settled with income from a different place.
// Merely asking commits nothing. A second visit must name the tenant and the
// loss before a signature gives up the share.
export function tableOffer(s) {
  const t = active(s);
  if (!owns(t)) return [];
  const p = person(s, t.post), r = rooms[t.post];
  return [option('ask', 'Ask ' + p.name + ' about our half',
    'Hear a proposal for ' + r.tenant + ' at ' + SITES[p.site] + '. Nothing changes until you sign.',
    r.tenant + ' would take work in place of the lease. Ask ' + p.name + ' at ' + SITES[p.site] + ' before you promise anything.',
    { xp: 0, record: false })];
}

export function tableDeed(s, c, mission) {
  const t = active(s), r = rooms[t.post], p = person(s, t.post);
  const loss = t.outcome === 'keep' ? gain(r, t.use) + ' here and in the next generation' :
    gain(r, 'hire') + ' and ' + gain(r, 'open') + ' this generation';
  const fee = c.built.tower || s.legacy.endings.crown === 'reign' ? 'The watch already covers the oath.' :
    'Both families will cover the cost of the oath.';
  return mission('tableDeed', t.post, 'A half share', 'See ' + p.name + ' about ' + r.tenant + '’s proposal. You can decline.',
    r.tenant + ' says, “' + r.request + '” ' + p.name + ' agrees to work with ' + r.tenant +
    '. The other family keeps the lease. ' + fee, [
      option('back', 'Keep our agreement', 'Return to the hearing. Give up nothing.',
        'You keep your half. The claimants return to the hearing with you.', {
          xp: 0, record: false, apply: a => { delete a.decisions.tenure; delete a.decisions.tableDeed; },
        }),
      option('give', 'Sign our half over to ' + r.tenant, 'Permanently give up ' + loss + '. No payment.',
        r.home + ' The two tenants sign and ask for a copy each.', {
          apply: a => { active(a).given = true; a.decisions.tenure = 'table'; },
        }),
    ]);
}

// Ordinary choices bind the turn and price. A signature must bind the actual
// owners and the public works that affect the alternatives on the same day.
export function tableStamp(s, c) {
  const t = s.table || active(s);
  return [s.seed, s.household, s.generation, c.day, c.built.tower || 0, c.built.house || 0,
    t?.post, t?.day, t?.use, t?.route, t?.outcome, s.decisions.deeds, s.legacy?.endings.crown].join('.');
}

const nat = n => Number.isSafeInteger(n) && n >= 0;
function validTerms(t, day) {
  return t && typeof t === 'object' && !Array.isArray(t) && Object.keys(t).length === 7 &&
    typeof t.post === 'string' && Object.hasOwn(rooms, t.post) && ['hire', 'open'].includes(t.use) &&
    nat(t.day) && t.day >= 2 && t.day <= day && ['', 'joint', 'private'].includes(t.route) &&
    nat(t.mark) && (t.route === 'joint' || t.mark === 0) &&
    (t.given === false || t.given === true && ['keep','share'].includes(t.outcome)) &&
    ['', 'leave', 'lapse', 'sell', 'keep', 'share', 'closed'].includes(t.outcome);
}

export function validTable(s, stats) {
  const t = s.table;
  for (const tie of Object.values(s.ties)) {
    if (tie.tableClosed !== undefined && (tie.tableClosed !== true || !tie.help)) return false;
  }
  if (t !== null && (!validTerms(t, s.day) || t.route || t.outcome || !s.ties[t.post]?.help || s.ties[t.post].tableClosed)) return false;
  let prior = t, day = t ? t.day : s.day;
  for (const [i, g] of s.lineage.entries()) {
    const row = g.table;
    if (row !== undefined) {
      if (prior || !validTerms(row, day) || (i === 0 ? row.outcome === 'lapse' : !row.outcome)) return false;
      day = row.day;
      const r = rooms[row.post];
      if (row.outcome === 'sell' && row.route !== 'private') return false;
      if (row.outcome === 'keep' && (!row.route || row.use !== r.wants)) return false;
      if (row.outcome === 'share' && row.route !== 'joint') return false;
      if (stats && row.route === 'joint') {
        if (!nat(stats[r.work] ?? 0) || (r.work === 'trade' && (!nat(stats.passiveTrade ?? 0) ||
          (stats.passiveTrade || 0) > (stats.trade || 0)))) return false;
        if (count(stats, r) < row.mark + (row.outcome === 'share' ? need(s) : 0)) return false;
      }
    }
    prior = row;
  }
  const d = s.decisions, deed = active(s);
  if (d.tenure === 'ask' && (!owns(deed) || s.endings.crown || d.appeal)) return false;
  if (d.tenure === 'table' || d.tenure === 'ask') {
    if (!['family','law'].includes(d.deeds)) return false;
  }
  return deed?.given ? d.tenure === 'table' && d.tableDeed === 'give' :
    d.tenure !== 'table' && d.tableDeed === undefined;
}
