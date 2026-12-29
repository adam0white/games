// A private petition. Nothing is saved until an heir takes it out of the
// household chest. The original agreement and letter stay with this case
// through later surveys and transfers. No changes to the room's rolls.
import { fnv1a } from '../../../kit/seed.js';
import { CAST, person } from './people.js';
import { ENDINGS, hard, option, topic } from './scenes.js';

const title = 'The Fifteenth Bowl';
// The coastal agreement decides where the cook filed the receipts.
// The earlier household charter decides which of three shifts it covered.
const stores = {
  pilot: {
    station: 'light', island: 'Westlight',
    trail: 'The pupils took the stairs two at a time. Look under the lowest tread.',
    coast: 'A thumb has left a black print in the margin. A bent spoon holds three slips together.',
  },
  commons: {
    station: 'green', island: 'Orchard Priory',
    trail: 'The cooks dried the tickets under the vine roof. Look behind the bread board.',
    coast: 'Three slips are folded into an old flour bag. A neat hand has crossed out the price of a spoon.',
  },
  charter: {
    station: 'salt', island: 'Salt Pans',
    trail: 'The tally clerk bound the receipts in oilskin. Look inside the drum at the pump.',
    coast: 'The cord comes away white with salt. Three slips lie flat against the skin of the drum.',
  },
};
const workers = {
  lamp: {
    duty: 'The lamp watch', worker: 'Pell', consent: false,
    witness: 'Pell writes, “Soren was at supper. I was on the ladder, holding the chimney down in the wind. They put my bowl on the top step.”',
    answer: '“My uniform belongs to my sister. I covered her shift. Leave both our names out of it.”',
    later: 'Up at Westlight a hook on the ladder holds a bowl level in a gale.',
  },
  stove: {
    duty: 'The kitchen fire', worker: 'Fenna', consent: true,
    witness: 'Fenna writes, “Fourteen spoons came back for washing. The fifteenth was mine. I ate over the drain while the water boiled.”',
    answer: '“Put my name beside the kitchen fire. I need a reference if I’m to cook aboard a ship.”',
    later: 'Fenna chalks the name of each ship hiring cooks on the door of the bakehouse.',
    named: 'Fenna takes the signed copy to the quay. Her next letter comes from a rye boat bound for the north.',
  },
  pump: {
    duty: 'The pump brake', worker: 'Yetta', consent: true,
    witness: 'Yetta writes, “They went to supper. I stood on the brake and ate with both hands. You can still see the heel of my boot in the wood.”',
    answer: '“Yes, use my name. The foreman owes me a shift. I’ll have the day off in writing.”',
    later: 'Yetta has fitted a second lever to the brake. The old one bears a deep heel mark.',
    named: 'Yetta pins the signed copy to the shift board. The foreman circles a free day. She spends it in bed.',
  },
};
const marks = {
  grain: ['barley ear', 'It comes from the seven sacks that dried at Greywood.'],
  cart: ['split wheel', 'It comes from the wheel the exile mended for Mara.'],
  case: ['wax gull', 'It comes from the seal on the order to open the floodgate.'],
};
const books = {
  commons: ['stove', 1], seed: ['pump', 2], scales: ['stove', 3],
  ferries: ['lamp', 1], spans: ['pump', 3], reeds: ['pump', 1],
  assembly: ['stove', 2], compact: ['lamp', 3], reign: ['lamp', 2],
};
const policies = {
  levy: {
    label: 'End the household levy', rank: 'trade', terms: 'Each crew pays for its own meals.',
    effect: 'Better bids at valley stalls.',
    note: 'I keep the chipped plates now. If a crew comes up short, we find a plate that costs less.',
    result: 'The market strikes a levy off your sales. Next supper, the watch passes a hat. One of the cooks has to ask twice.',
  },
  relief: {
    label: 'Hire a second hand', rank: 'craft', terms: 'Pay the first wages. The trainees share your workshop.',
    effect: 'Use fewer materials for equipment.',
    note: 'We got back an hour early. Spent it trying to teach the new hand to whistle through a reed.',
    result: 'Two names go on each shift. The new hands spend their first free evening showing your apprentice how to mend a cracked pot.',
  },
  kitchen: {
    label: 'Keep a public kitchen', rank: 'rest', terms: 'Supply the first pot. No ticket needed.',
    effect: 'Recover more health at rest.',
    note: 'I put the ladle out through the window. The people at the back of the queue fed themselves.',
    result: 'The cook puts the first bowl aside for whoever has to stay at work. Someone comes to your fire with the pot still warm.',
  },
};
const terms = p => p?.ending || p?.prior;
const eligible = (s, c) => s.generation > 1 && s.legacy?.letter && terms(c.straits);
const station = b => stores[b.agreement.ending];
const hand = b => workers[books[b.law][0]];
const author = (s, b) => person({ ...s, generation: b.origin - 1 }, b.writer).name;
const sign = (mark, n) => marks[mark][0] + ' · ' + n + (n === 1 ? ' cut' : ' cuts');
const label = b => sign(b.mark, books[b.law][1]);
const rank = b => policies[b.policy].rank;

function open(s, c) {
  const { from, letter } = s.legacy;
  return {
    origin: s.generation, day: c.day, owner: from, writer: letter.npc, law: letter.law,
    mark: s.opening, agreement: { ...terms(c.straits) }, read: 0, landed: 0, hint: false,
    found: false, asked: false, evidence: '', policy: '', signed: 0, review: 0, active: false,
    paused: false,
  };
}

function phase(b) {
  if (!b) return 'petition';
  if (b.paused) return 'shelf';
  if (b.signed) return 'receipt';
  if (!b.read) return 'book';
  if (!b.landed) return 'cross';
  if (!b.found) return 'match';
  if (!b.evidence) return 'permission';
  return b.policy ? 'sign' : 'hearing';
}

// Each signature includes the day, the seat and the specific papers on view.
// Reading an old petition must never open today's hearing on different terms.
function stamp(s, day, b) {
  const a = b.agreement;
  return [s.seed, s.household, s.generation, day, b.origin, b.writer, b.law,
    b.mark, a.ending, a.generation, a.day, b.evidence, b.policy].join('.');
}
// Old solo files can contain a successful reading after a different desk
// had closed. Only the importer can request the old directions, for one
// synchronous retry. The ordinary authority still rebuilds the entire
// signed choice ID, speaker, location, costs and worker permissions.
const original = new WeakSet();
export function replayPetition(s, a, retry) {
  if (a.kind !== 'choice' || typeof a.choice !== 'string' || !s.legacy?.letter || s.bowl?.signed) return;
  const step = phase(s.bowl), key = a.choice.split('.')[3];
  if (!a.choice.startsWith([s.turn, a.npc, step, ''].join('.'))) return;
  const paper = a.npc === 'home' && ['open', 'shelf', 'resume'].includes(key);
  const book = step === 'book' && a.npc === s.bowl.writer && key === 'read';
  const clerk = a.npc === 'sefa' && (step === 'match' || step === 'permission');
  if (!paper && !book && !clerk) return;
  original.add(s);
  try { return retry(); }
  finally { original.delete(s); }
}

// A page can outlive the writer. An absent clerk cannot record a worker’s
// consent, and a missing steward cannot sign a new agreement.
export function closedOffice(s, lost) {
  const closed = id => s.memorial?.[id] || lost(id);
  if (s.bowl?.signed || original.has(s)) return '';
  if (!s.bowl?.evidence && closed('sefa')) return 'The toll office is closed.';
  return closed('varric') ? 'The steward’s office is closed.' : '';
}

function lead(s, b, c) {
  const lost = id => c.deceased.includes(id);
  const office = closedOffice(s, lost);
  if (office) return ['home', office + (!b ? ' The cook’s letter stays in the chest.' :
    b.paused ? ' The papers are filed unsigned. No fee was paid.' :
      ' File the papers at your household chest. No fee is due.'), 'file'];
  if (!b?.read && !b?.paused && !original.has(s)) {
    const writer = b?.writer ?? s.legacy.letter.npc;
    if (s.memorial?.[writer] || lost(writer))
      return ['home', 'The writer’s post has closed. Read the copy in your household chest.', 'copy'];
  }
  switch (phase(b)) {
    case 'petition': return ['home', 'A cook asks for a hearing. Look for the Fifteenth Bowl at your household chest.'];
    case 'shelf': return ['home', 'The papers are safe. Take them out of the household chest whenever you want.'];
    case 'book': return [b.writer, 'Ask ' + person(s, b.writer).name + ' for the relief book kept by ' + author(s, b) + '.'];
    case 'cross': return [null, 'Take the free ferry at Long Quay. At ' + station(b).island + ', follow the path to the station. Copy the three slips.'];
    case 'match': return ['sefa', 'Compare the slips at the toll fort. The household book shows ' + label(b) + '.'];
    case 'permission': return ['sefa', 'Agree with the clerk how to record the watch. The worker decides whether to sign.'];
    case 'hearing': return ['varric', 'Take the correction to the steward. Decide who pays for the next watch.'];
    case 'sign': return ['varric', 'To sign at the keep · ' + price(b, c, b.policy).caption + ' You can choose again.'];
    case 'receipt': return ['home', b.review < s.generation ?
      b.owner + '’s account is in the chest. Your household can renew the terms or decline.' :
      policies[b.policy].label + (b.active ? ' · +1 ' + rank(b) + ' this generation.' : ' · You let the agreement rest.')];
  }
}

export function bowlEntry(s, c) {
  const b = s.bowl;
  if (!b && !eligible(s, c)) return null;
  const [npc, text, route] = lead(s, b, c);
  if (!b && route === 'file') return null;
  return { id: 'bowl', title, text, npc, site: npc === 'home' ? 'camp' : npc ? person(s, npc).site : 'harbour',
    campaign: 'Household petition', optional: !b || b.paused || !!b.signed,
    done: b?.review === s.generation || (route === 'file' && b.paused) };
}

// During a voluntary crossing the usual chart points to the right landing.
// A cargo destination and a manually selected course still take precedence.
export function bowlGoal(s) {
  const b = s.bowl;
  if (phase(b) !== 'cross') return null;
  const job = station(b);
  return { id: 'straits', site: job.station, title, done: false,
    text: job.island + ' · ' + job.trail + ' Look for the three slips at the station.' };
}

// The original station keeps the cook’s answer, even when the household
// changes the sailing agreement. A sealed response names no witness.
export function bowlReceipt(s, site) {
  const b = s.bowl;
  if (!b?.signed || station(b).station !== site) return '';
  return ' A note for ' + b.owner + ' from the cook. “' + policies[b.policy].note + '”';
}

// The special station action changes the petition alone. It neither signs
// nor renews a sailing agreement. The authority checks proximity on foot.
export function bowlTicket(s, day, site) {
  const b = s.bowl;
  if (phase(b) !== 'cross' || station(b).station !== site || day < s.day) return null;
  return {
    id: ['bowl', s.turn, stamp(s, day, b), site].join('.'), key: 'slips',
    label: 'Copy the three slips', detail: title + ' · ' + station(b).trail,
    cost: {}, reward: {}, xp: 0, disabled: '',
  };
}

export function collectTicket(s, day, site, id) {
  const slip = bowlTicket(s, day, site);
  if (!slip || id !== slip.id) return { ok: false, message: 'Check the petition and the landing.' };
  const b = s.bowl;
  b.landed = day;
  s.day = day;
  s.turn++;
  return { ok: true, title, cost: {}, reward: {}, xp: 0,
    message: station(b).coast + ' Return by South Roads. The clerk at Toll Fort can compare the slips with your book.' };
}

function slips(b) {
  // One other slip bears this household's mark, and one has the same
  // number of cuts. The book disambiguates them without a memory test.
  const [, number] = books[b.law], family = Object.keys(marks);
  const other = family[(family.indexOf(b.mark) + 1) % family.length];
  const roles = Object.keys(workers), shift = roles.indexOf(books[b.law][0]);
  const jobs = roles.map((_, i) => roles[(shift + i) % roles.length]);
  return jobs.map((job, i) => ({
    job, printed: i === 0 ? label(b) : i === 1 ? sign(b.mark, number % 3 + 1) : sign(other, number),
  }));
}

function compare(s, b) {
  const paper = slips(b);
  const cut = fnv1a([s.seed, b.origin, b.law, b.mark]) % 3;
  const choices = paper.slice(cut).concat(paper.slice(0, cut));
  return choices.map(({ job, printed }) => {
    const matches = job === books[b.law][0];
    const message = matches ? 'The two halves fit. Fourteen ate together. One stayed at work. ' + hand(b).witness :
      'The clerk lays the slip beside the book. “Check both the mark and the cuts. We have time.”';
    return option(job, workers[job].duty, printed, message, {
      xp: matches ? 10 : 0, record: matches,
      apply: a => { if (matches) a.bowl.found = true; else a.bowl.hint = true; },
    });
  });
}

function file(b) {
  const j = hand(b);
  const choices = [option('post', 'Enter only the post', 'The account can be corrected without a name.',
    'The clerk writes “' + j.duty + '”. The person’s name stays in the folded letter.', {
      apply: s => { s.bowl.evidence = 'post'; },
    })];
  if (!b.asked) choices.push(option('ask', 'Ask to use the signature', 'Let ' + j.worker + ' decide.', j.answer, {
    apply: s => { s.bowl.asked = true; },
  }));
  else if (j.consent) choices.push(option('name', 'File ' + j.worker + '’s signed account',
    'Keep a copy in the register at the fort.', 'The clerk signs a second copy and sends it to ' + j.worker + '.', {
      apply: s => { s.bowl.evidence = 'name'; },
    }));
  return choices;
}
function price(b, c, key) {
  if (key === 'kitchen') {
    const count = (hard(c) ? 4 : 2) - Number(b.mark === 'grain');
    return { cost: { grain: count }, caption: count + ' barley.' +
      (b.mark === 'grain' ? ' The Greywood claim reduces the cost by 1 barley.' : '') };
  }
  if (key === 'relief') {
    const count = (hard(c) ? 6 : 3) - Number(b.mark !== 'grain');
    const allowance = b.mark === 'cart' ? ' Your earlier cart claim reduces the cost by 1 crown.' :
      b.mark === 'case' ? ' The royal seal reduces the cost by 1 crown.' : '';
    return { cost: { coin: count }, caption: count + ' crowns.' + allowance };
  }
  return { cost: {}, caption: 'No payment.' };
}
function benefit(key) {
  const p = policies[key];
  return '+1 ' + p.rank + ' up to 3. ' + p.effect;
}
const proof = b => b.evidence === 'name' ?
  hand(b).worker + ' receives a copy under their own name.' : 'The register names only the post.';

function verdict(b, c) {
  const next = policies[b.policy];
  const result = 'The cook gets the withheld pay. ' + proof(b) + ' ' + next.result;
  return [
    option('sign', 'Sign · ' + next.label, benefit(b.policy) + ' A later heir decides again.', result, {
      cost: price(b, c, b.policy).cost, xp: 32, apply: s => {
        s.bowl.signed = s.bowl.review = s.generation;
        s.bowl.active = true;
      },
    }),
    option('back', 'Choose again', 'Nothing has been paid.', 'The steward gives the unsigned paper back.', {
      record: false, apply: s => { s.bowl.policy = ''; },
    }),
  ];
}

function after(s, b, show) {
  const p = policies[b.policy], j = hand(b);
  const heading = b.owner + ' · ' + station(b).island + ' · ' + label(b) + '. ';
  const history = b.signed === s.generation ? p.result : 'The steward’s copy reads “' + p.label + '”.';
  const memory = heading + history + ' ' + (b.evidence === 'name' ? j.named : proof(b) + ' ' + j.later);
  if (b.review === s.generation) return show(memory + (b.active ? ' ' + benefit(b.policy) : ' You have no obligation this generation.'));
  const reply = active => a => { a.bowl.review = a.generation; a.bowl.active = active; };
  return show(memory + ' The papers pass to you. Will you keep these terms?', [
    option('keep', 'Renew · ' + p.label, benefit(b.policy) + ' No new fee.',
      'You sign for your own years. The cook’s old receipt goes back in the book.', { apply: reply(true) }),
    option('leave', 'Let it rest this generation', 'Give up the benefit. Future holders decide for themselves.',
      'You leave the next signature blank. The cook keeps the payment.', { apply: reply(false) }),
  ]);
}

export function bowlScene(s, c, npc) {
  const b = s.bowl;
  if (!b && (npc !== 'home' || !eligible(s, c))) return null;
  const step = phase(b), [who, next, route] = lead(s, b, c);
  if (npc !== 'home' && npc !== who) return null;
  const show = (text, choices = []) => ({
    ...topic('bowl', step, npc, 'Fifteenth bowl', title, text, choices),
    paper: stamp(s, c.day, b || open(s, c)) + (route ? '.' + route : ''),
  });
  const shelve = a => { a.bowl.paused = true; a.bowl.policy = ''; };
  if (route === 'file') return show(next, !b || b.paused ? [] : [
    option('file', 'File the petition', 'Keep the evidence. No payment or benefit.',
      'You fold the unsigned papers around the cook’s letter. No fee was paid.', { apply: shelve }),
  ]);
  if (!b) return show('A letter from the cook addressed to ' + s.legacy.from +
    '. “Your household asked us to feed the fourteen people who came back from the Tern. Customs found fifteen bowls on the bill and called it theft. They’ve stopped my pay.”', [
    option('open', 'Take the petition', route === 'copy' ? 'Read the copy in this chest and visit a coastal station. You may put it aside without paying.' :
      'Visit the old writer’s post and a coastal station. You may put it aside without paying.',
      'The bill bears the same mark as the letter from ' + s.legacy.letter.from + '. ' +
        (route === 'copy' ? 'A copy of the relief book lies under the letter.' :
          'Ask ' + person(s, s.legacy.letter.npc).name + ' for the relief book.'), {
          apply: a => { a.bowl = open(a, c); },
        }),
  ]);
  if (step === 'receipt') return after(s, b, show);
  if (step === 'shelf') return show(next, [
    option('resume', 'Take out the petition', 'Continue with the same papers.', 'You unfold the letter.', {
      record: false, apply: a => { a.bowl.paused = false; },
    }),
  ]);
  const shelf = option('shelf', 'Put the petition aside', 'Keep the evidence. Any unsigned terms lapse.',
    'You put the papers back under the letters.', { record: false, apply: shelve });
  if (npc === 'home' && route !== 'copy') return show(next, [shelf]);
  if (step === 'book') return show((route === 'copy' ? 'The page smells of damp wool. ' : '') +
    author(s, b) + ' kept a line for ' + b.owner + ' under “' + ENDINGS[b.law].title +
    '”. ' + label(b) + '. ' + marks[b.mark][1], [
    option('read', 'Copy the household mark', 'Keep the mark and number of cuts together.',
      'Your copy reads ' + label(b) + '. The other half went to ' + station(b).island + '. Travel from Long Quay.', {
        xp: 8, apply: a => { a.bowl.read = c.day; },
      }),
    ...(route === 'copy' ? [shelf] : []),
  ]);
  if (step === 'match') return show('These slips come from three different suppers. Which one matches both the household mark and the number of cuts? Your copy reads ' +
    label(b) + '.' + (b.hint ? ' Check the symbol and the number together.' : ''), compare(s, b));
  if (step === 'permission') return show(b.asked ? hand(b).answer : hand(b).witness, file(b));
  if (step === 'hearing') return show('Fourteen ate at the table, and one person was still working. I’ll release the cook’s pay. Before I sign, choose how the next shift will be fed and staffed.',
    Object.entries(policies).map(([key, p]) => option(key, p.label, price(b, c, key).caption + ' ' + p.terms + ' ' + benefit(key),
      'The steward drafts the terms. Read them again before signing.', {
        record: false, apply: a => { a.bowl.policy = key; },
      })));
  return show(price(b, c, b.policy).caption + ' ' + policies[b.policy].terms +
    ' ' + proof(b) + ' You cannot reverse a signature.', verdict(b, c));
}

export function bowlBenefits(s, ranks) {
  const b = s.bowl;
  if (b?.active && b.review === s.generation) {
    const k = rank(b);
    ranks[k] = Math.min(3, ranks[k] + 1);
  }
}
export function bowlNotice(s) {
  if (!s.bowl) return '';
  if (s.bowl.signed) return ' The Fifteenth Bowl terms lapse. The next holder can renew them at home.';
  return ' The petition stays in the chest. Any unsigned terms lapse.';
}
export function passBowl(s) {
  if (s.bowl && !s.bowl.signed) s.bowl.policy = '';
}

const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(k => has(o, k));
const nat = n => Number.isSafeInteger(n) && n >= 0;
const fields = ['origin', 'day', 'owner', 'writer', 'law', 'mark', 'agreement', 'read', 'landed',
  'hint', 'found', 'asked', 'evidence', 'policy', 'signed', 'review', 'active', 'paused'];

// The family and the ship keep different histories. Compare surviving
// originals before accepting a copy. The household can retain only one
// docket, even after the older letter or coast agreement leaves its book.
export function validBowl(s, holder) {
  const b = s.bowl;
  if (b === undefined) return true;
  if (!exact(b, fields) ||
      !['day', 'origin', 'read', 'landed', 'signed', 'review'].every(k => nat(b[k])) ||
      !['hint', 'found', 'asked', 'active', 'paused'].every(k => typeof b[k] === 'boolean') ||
      b.origin < 2 || b.origin > s.generation || !b.day || b.day > s.day ||
      !has(marks, b.mark) || b.mark !== s.opening || !has(books, b.law) ||
      !CAST.some(p => p.id === b.writer) || typeof b.owner !== 'string' ||
      !b.owner.length || b.owner.length > 48) return false;
  const row = s.lineage.find(g => g.generation === b.origin - 1);
  if (row && (row.name !== b.owner || row.partner && row.partner !== author(s, b))) return false;
  if (b.origin === s.generation &&
      (s.legacy.letter.npc !== b.writer || s.legacy.letter.law !== b.law || s.legacy.from !== b.owner)) return false;

  const a = b.agreement;
  if (!exact(a, ['ending', 'day', 'generation']) || !has(stores, a.ending) ||
      !nat(a.generation) || !a.generation || a.generation > b.origin ||
      !nat(a.day) || !a.day || a.day > b.day) return false;
  if (holder) {
    const sea = holder.straits, current = terms(sea);
    if (!current || current.generation < a.generation || current.day < a.day ||
        !sea.prior && current.generation !== a.generation ||
        !Array.isArray(holder.coasts) || !holder.coasts.includes(station(b).station)) return false;
    for (const agreement of [sea.ending, sea.prior]) {
      if (!agreement) continue;
      if (agreement.generation === a.generation &&
          (agreement.ending !== a.ending || agreement.day !== a.day)) return false;
      if (agreement.generation > a.generation && (agreement.generation < b.origin || agreement.day < b.day)) return false;
    }
  }

  if (b.read && (b.read < b.day || b.read > s.day) ||
      b.landed && (!b.read || b.landed < b.read || b.landed > s.day) ||
      (b.found || b.hint) && !b.landed || b.asked && !b.found ||
      !['', 'post', 'name'].includes(b.evidence) || b.evidence && !b.found ||
      b.evidence === 'name' && !(b.asked && hand(b).consent) ||
      b.policy !== '' && !(has(policies, b.policy) && b.evidence && !b.paused)) return false;
  if (!b.signed) return !b.review && !b.active;
  return !!b.policy && b.signed >= b.origin && b.review >= b.signed && b.review <= s.generation &&
    (b.review !== b.signed || b.active);
}
