// The Last Sounding
//
// The host starts w.signals = [] and p.straits = null. The host checks the
// traveller has landed and can reach ISLANDS[site].goal on foot. On success,
// apply cost, reward, xp and (once) the returned island ID in signal to
// w.signals in the same transaction. Tickets and optional coat readings
// record a visit in p.story. Other choices change only p.straits.
// seaVisit, seaGoal, seaLife and validStraits are pure.
//
// The wreck, keeper and signal lights follow the room calendar. An unfinished
// investigation passes intact to a new adult heir. After settlement an heir
// may survey all five stations again to renew or change the agreement. The
// old terms apply until the new signature. Only the last agreement and current
// survey are retained. Run validStraits(w,p) on each traveller at restore.
import { fnv1a } from '../../../kit/seed.js';
import { gone } from '../absence.js';
import { hard } from './scenes.js';
import { islandNote, readIsland } from './coat-islands.js';
import { bowlGoal, bowlReceipt, bowlTicket, closedOffice, collectTicket } from './bowl.js';

export const seaPeople = [
  { id: 'maud', site: 'roads', name: 'Maud', role: 'Keeper', age: 54, sex: 'female',
    style: 'bun', skin: 3, hair: 5, color: '#575579', seed: 'keeper-maud' },
  { id: 'soren', site: 'arch', name: 'Soren', role: 'Pilot', age: 44, sex: 'male',
    style: 'crop', skin: 2, hair: 0, beard: true, color: '#927535', seed: 'pilot-soren' },
];

const coast = ['roads', 'light', 'green', 'salt', 'arch'];
const stations = ['light', 'green', 'salt'];
const places = { roads: 'South Roads', light: 'Westlight', green: 'Orchard Priory', salt: 'Salt Pans', arch: 'Crown Arch' };
const short = { light: 'Tower', green: 'Priory', salt: 'Pans' };
const voices = { roads: 'Maud', light: 'The keeper’s order', green: 'A letter under the vines', salt: 'The pump ledger', arch: 'Soren' };
export function seaRecord(w, site) {
  if (site === 'roads' && gone(w, 'maud')) return 'the customs roll';
  if (site === 'arch' && gone(w, 'soren')) return 'the pilot’s log';
  return '';
}
const title = 'The Last Sounding', survey = 'The pilots’ return';
const effects = {
  pilot: ['The pilots’ school', 'The wind dial suggests a heading to your selected island and warns of an unsafe course.'],
  commons: ['Five open kitchens', 'One extra flatbread on your first coastal delivery each day.'],
  charter: ['A working passage', 'Imported cargo costs one crown less at coastal stalls.'],
};
// Keepers remember who did the unpaid work under the preceding agreement.
const renewal = {
  pilot: {
    desk: 'The pilots’ school taught six crews to read the bells. It also kept Soren up six nights a week. If we renew the agreement, who covers his night off?',
    pilot: 'The pupils put a fresh name beside every night watch. They leave Soren off the list on his birthday. He writes it on the calendar to make sure.',
    commons: 'A pupil carries a kettle into the old classroom. The crew on kitchen duty will answer the late bell. Soren asks for a bowl to take home.',
    charter: 'The merchants hire two graduates for the late boat. It takes Soren two trips to carry their books out of the school.',
  },
  commons: {
    desk: 'The kitchen book shows a meal for every sailor on the night watch. I can’t find the cooks in it. If we renew the agreement, who feeds them?',
    pilot: 'The cooks keep the pots. The pilots take the late watch and make the first lesson a hot meal for the people who just came off it.',
    commons: 'Maud turns the page. Five cooks sit down to eat. On each line where a name should go a sailor has made a little mark with a spoon.',
    charter: 'Every cargo boat pays for a meal on shore. The cooks send their first bill to the merchants with five extra places on it.',
  },
  charter: {
    desk: 'A full boat pays for a watch. An empty boat pays nothing. I’ve got two relief boats waiting outside with nobody to guide them in. Can we renew these terms?',
    pilot: 'Soren gives the empty boats a pair of students each. Maud closes the toll book as the first boat slips in. She keeps the page with the crew list.',
    commons: 'Both relief crews come ashore to supper. The cook from the pans takes them out again with hot bread for the other four stations.',
    charter: 'Maud charges the outward cargo for both halves of the trip. As the empty boats come in the relief crews can hear the watch counting them home.',
  },
};

// Choice keys persist across surveys. Each island offers two defensible
// accounts. No one must surrender a passenger's name to prove a rescue.
const accounts = {
  roads: {
    first: 'The Tern never returned, and the roll lists three crew and eleven salt workers as lost. One of those people came to my desk asking for her boots. The roll still says she’s missing.',
    choices: [
      ['roll', 'Open a roll of survivors', 'Check the head count without taking a fee.',
        'Maud draws fourteen little squares. “Bring back a mark for each one.”',
        'Maud opens the old roll beside the new one. There’s an empty column for unpaid work.'],
      ['bond', 'Stand surety for the hull', 'Your deposit covers the charter. Customs returns it if you sign a different agreement.',
        'Maud puts the money in the customs box. “They’ll have to give us time to hear the pilot.”',
        'The customs clerk puts your deposit against the next sailing and signs the receipt.'],
    ],
  },
  light: {
    first: 'A rope hangs where the clapper was. A note in the splice reads “When they call, give the pilot the clapper. Get the people off first. Read this at the hearing. Maud.”',
    again: 'The tower book gives two times for every call. The first is when a crew pulled the rope. The second is when somebody answered. Some entries are hours apart.',
    choices: [
      ['order', 'Take a copy of the signed order', 'Put the keeper’s responsibility on record.',
        'The copy bears the customs seal. Maud gave the order to leave the cargo behind.',
        'The copy shows which shifts had nobody on watch. The keeper has signed the margin herself.'],
      ['rope', 'Measure the signal rope', 'Show how the crew passed a warning without a lamp.',
        'Salt has dried on the rope above the door. The line ran all the way down the cliff to a boat.',
        'There’s a second pull at the foot of the cliff now. A wet crew needn’t climb the stairs to call.'],
    ],
  },
  green: {
    first: 'Eleven pear grafts sit in wet moss. Each has a different mark. A note says, “We cut these here the morning after the rescue. Three of us will speak at the hearing. The rest want the marks to stand.”',
    again: 'Eleven young pear trees are listed in the priory book. The growers have offered fruit for the crews. Three will speak in public. The rest left their marks.',
    choices: [
      ['marks', 'Take the eleven marks', 'Keep the names at the priory. Count the kitchen pledges.',
        'Eleven marks for eleven people. A cook has added a promise of bread for every crew that brings somebody home.',
        'The cook sends a bundle of marked sticks. Each one is good for a meal at the cloister.'],
      ['voices', 'Invite the three volunteers', 'Bring witnesses to the customs hearing.',
        'The volunteers ask to read their own accounts. The first begins with a pair of boots left to dry at South Roads.',
        'The three growers sign their own words. One has counted every basket that went aboard unpaid.'],
    ],
  },
  salt: {
    first: 'Water reached the third white band on the pump mast. Beside it hangs a drum made from the Tern’s planking. The ledger lists eleven people on the last shift. The last entry is in salt-stiff chalk.',
    again: 'Each band on the mast now has a date. The pump crew has a book of lost working hours and a second book of cargo saved by the warning.',
    choices: [
      ['gauge', 'Read the high-water marks', 'Show how little time a warning buys.',
        'The third mark is above the roofs. The Tern could take the workers or the salt. The pilot chose the workers.',
        'The last boat reached the quay with a hand’s breadth of water below its keel. The warnings must come sooner.'],
      ['weight', 'Check the salt weights', 'Price the missing cargo from signed receipts.',
        'The clerk had weighed the salt before the tide came in. The pilot took no cargo away. The wet salt is still in the beds.',
        'The receipts cover every boat that came through before the water turned. The merchants can afford a watch.'],
    ],
  },
  arch: {
    first: 'There were three of us on the Tern and eleven workers stranded on the flats. I ran the boat ashore so the workers could climb up. The other two crew took them on to the priory. I cut up the Tern to make a landing.',
    again: 'The last page of my log is full. People keep finding the passage, which is good. They still ask me to go out with them every time. I’d like to teach somebody else.',
    choices: [
      ['crew', 'Ask Soren to teach a relief crew', 'Let the pilots and cooks organise the watches.',
        '“If they’ll feed the night shift, yes.” He taps three marks in the keel. “I want to teach them what a boat hears in fog.”',
        '“Three of them are ready. One made the crossing yesterday without my help. I watched from the landing.”'],
      ['log', 'Ask to use Soren’s signed log', 'Let the pilot speak for the crew at customs.',
        '“You may read this aloud.” The last three entries are the crew taking turns on watch after the landing. All three lived.',
        '“File this. I’ve written every missed signal down, including two of my own.”'],
    ],
  },
};

// The old signatures still count at customs. No one can ask a dead
// keeper to act, but either book can carry the hearing to completion.
const papers = {
  roads: {
    first: 'Maud died before the roll could be closed. Fourteen people from the Tern are listed as lost. Beside one entry she wrote “Came in person for her boots.”',
    again: 'Maud’s last roll has two columns. The crew signed for the wages. The column for unpaid work is blank.',
    choices: [
      ['roll', 'Open a roll of survivors', 'Check the head count without taking a fee.',
        'The loose leaf has fourteen squares. One mark for every person who got home.'],
      ['bond', 'Stand surety for the hull', 'Customs returns the deposit unless you choose the charter.',
        'The deposit goes into the customs box. The counterfoil tears off along the dotted line.'],
    ],
  },
  arch: {
    first: 'Soren’s log survived him. “Three hands aboard. Eleven on the flats. I ran my boat ashore and cut her up for a landing.” A strip of hull still serves as the first step.',
    again: 'The pupils have sewn a new page into Soren’s log. Three of them made the passage alone last week.',
    choices: [
      ['crew', 'Enrol a relief crew', 'Give the pilots and cooks the lesson notes.',
        'The last lesson is in a different hand. “Go below and shut your eyes. Tell me which bell is nearest.”'],
      ['log', 'File the signed log', 'Read the pilot’s account at customs.',
        'Three hands took the watch in turn on the landing. All three signed the log.'],
    ],
  },
};
const lamps = {
  roads: ['wood', 'Fit a signal bell to the crane', 'A bell rings above the customs steps. One of the crew answers from the pier.'],
  light: ['iron', 'Hang a second clapper', 'The new clapper clears the wall. The watch can ring from the foot of the cliff.'],
  green: ['wood', 'Hang a sounding board under the vines', 'Two pieces of pear wood make a dry, sharp knock. The gardeners can hear it from the boats.'],
  salt: ['wool', 'Stretch a new head on the drum', 'The pump crew packs the rim with wool. The drum carries even over the vanes.'],
  arch: ['rope', 'Hoist the last bell between the ribs', 'Soren backs away to hear it. “There. A boat can find the landing in the dark.”'],
};

const named = (s, site) => s.marks.find(m => m.site === site)?.key;
const all = s => s.marks.length === coast.length;
const decided = s => Boolean(s.sound?.result);
const speakingPlace = site => site === 'roads' || site === 'arch';
const deposit = w => hard(w) ? 3 : 2;
const current = s => s?.ending || s?.prior || null;
const fresh = (w, p, prior = null, raised = []) => ({
  generation: p.story.generation, started: w.day, updated: w.day, marks: [], raised, sound: null, prior, ending: null,
});

export function seaLife(w, p) {
  const ending = current(p.straits)?.ending || null;
  return { ending, fare: Number(ending === 'charter'), stock: Number(ending === 'commons'), beacon: ending === 'pilot' };
}

// All three calls are visible as text. The same valley always uses the same
// call order. Two boats in one room can share a chart.
function order(seed) {
  const calls = [...stations];
  const n = fnv1a('sounding/' + seed) % 6;
  if (n >= 3) calls.reverse();
  return calls.slice(n % 3).concat(calls.slice(0, n % 3));
}
function beats(seed, site) {
  const n = order(seed).indexOf(site) + 1;
  return n ? short[site] + ' · ' + n + (n === 1 ? ' stroke.' : ' strokes.') : '';
}

function destination(s) {
  const last = s.marks.at(-1)?.site;
  if (all(s)) return speakingPlace(last) ? last : 'roads';
  if (!s.prior && !s.marks.length && s.raised.length) return s.raised.at(-1);
  // The east and west approaches are equally valid. Continue around the
  // coast in the direction chosen by the first stop away from customs.
  const reverse = s.marks.find(m => m.site === 'salt' || m.site === 'light')?.site === 'salt';
  const path = reverse ? ['roads','salt','arch','green','light'] : ['roads','light','arch','green','salt'];
  return path.find(site => !named(s, site));
}

export function seaGoal(w, p) {
  const petition = bowlGoal(p.story);
  if (petition) return petition;
  const s = p.straits || fresh(w, p);
  if (s.ending) {
    const [name, text] = effects[s.ending.ending];
    const renew = s.ending.generation < p.story.generation;
    return { id: 'straits', site: 'roads', title: name, done: true,
      text: text + (renew ? ' You may renew the terms at any island.' : '') };
  }
  const site = destination(s);
  const held = named(s, 'roads') === 'bond';
  const inherited = s.generation !== p.story.generation && !held ? 'Your household left this inquiry open. ' : '';
  const bond = held ? ' Customs still holds your deposit of ' + deposit(w) + ' crowns.' : '';
  const next = all(s) ? (decided(s) ? 'Set the terms' : 'Answer the three calls') + ' at South Roads or Crown Arch.' :
    s.marks.length ? s.marks.length + '/5 accounts · Try ' + places[site] + ' next. Any order works.' :
      (speakingPlace(site) && !seaRecord(w, site) ? 'Meet ' + voices[site] + ' at ' : 'Read the account at ') + places[site] + '. You can start on any island.';
  return { id: 'straits', site, title: s.prior ? survey : title, done: false, text: inherited + next + bond };
}

// A visitor may inspect a chart without changing the active inquiry. Keep
// an accepted freight destination or a course above its next suggestion.
export function sailingLead(w, p) {
  const site = p.course || p.cargo?.to;
  const hearing = seaGoal(w, p);
  // Older households wrote the next station into course after every
  // reading. Treat a matching suggestion as the inquiry, not a detour.
  if (!site || !Object.hasOwn(places, site) || !w.lived && !p.cargo && site === hearing.site) return hearing;
  const delivery = p.cargo?.to === site;
  if (p.aboard && p.aboard !== p.id && !delivery) return { id: 'straits', site, course: true,
    title: 'Your chart · ' + places[site], text: 'Hold forward to row. The skipper steers.', done: false };
  return { id: 'straits', site, course: true, title: delivery ? 'Deliver at ' + places[site] : 'Course · ' + places[site],
    text: delivery ? 'Hand the sealed crate to the dock crew.' : 'Steer for the blue flags at ' + places[site] + '.',
    done: false };
}

function ledger(w, p, s) {
  // A count alone would accept a quote from a different hearing at the same
  // price. Record one digit per account (two choices on each of five islands).
  const records = s.marks.map(({site, key}) => coast.indexOf(site) * 2 +
    accounts[site].choices.findIndex(([id]) => id === key)).join('');
  const mask = a => coast.reduce((n, id, i) => n + (a.includes(id) ? 1 << i : 0), 0).toString(36);
  const term = a => a ? Object.keys(effects).indexOf(a.ending) + 1 : 0;
  const papers = (seaRecord(w,'roads') ? 1 : 0) + (seaRecord(w,'arch') ? 2 : 0);
  return ['straits', w.seed.toString(36), deposit(w), p.story.generation, s.generation, w.day, records + (papers ? 'r' + papers : ''),
    mask(w.signals) + mask(s.raised), [term(s.prior),term(s.ending),
      Number(!!s.sound?.mistake),s.sound?.result?.[0]].join('')].join('.');
}
const nouns = { wood: 'timber', grain: 'barley', coin: 'crowns', wool: 'wool', iron: 'iron', rope: 'rope' };
function costText(cost, bag) {
  const missing = Object.entries(cost).filter(([key, n]) => !Number.isSafeInteger(bag[key]) || bag[key] < n);
  return missing.length ? 'Bring ' + missing.map(([key,n]) => n + ' ' + nouns[key]).join(' and ') + '.' : '';
}

const soundName = path => path.map(id => short[id]).join(' · ');
function hearing(w, site, s, add) {
  const right = order(w.seed);
  const notes = stations.map(id => beats(w.seed, id)).join(' ');
  const missed = s.sound?.mistake;
  const working = stations.every(id => w.signals.includes(id));
  const person = seaRecord(w,site) ? 'the watch' : voices[site];
  const first = missed ? 'The boat waited for another call. Read your notes from one stroke to three.' :
    'In fog the lamp disappears. Call the stations from one stroke to three. The boat must hear them in that order.';
  const route = [right, [...right].reverse(), [right[1], right[2], right[0]]];
  // Keep room for an unlit station on a four-button phone panel.
  const n = fnv1a('pilot/' + w.seed);
  if (!w.signals.includes(site)) route.splice(1 + (n >>> 4) % 2, 1);
  const start = n % route.length;
  const paths = missed ? [right] : route.slice(start).concat(route.slice(0, start));
  for (const path of paths) {
    const good = path.every((id,i) => id === right[i]);
    add({ key: path.join('-'), label: soundName(path), detail: 'Relay the calls to the crew.',
      message: good ? 'The bell at the far end answers. A little boat comes into the landing without a single lamp in sight.' :
        'Two answers came together. The boat stays outside. Try again with the chart or give the call to ' + person + '.',
      xp: good ? (missed ? 6 : 12) : 0,
      apply: a => { a.sound = { mistake: Boolean(missed || !good), result: good ? 'own' : '' }; } });
  }
  add({ key: 'guide', label: working ? 'Let the three stations answer' : 'Ask ' + person + ' to lead',
    detail: 'Read the whole call with the crew.',
    message: soundName(right) + '. ' + (working ? 'The watch returns every call. The boat comes in.' :
      (person === 'the watch' ? 'A pupil' : person) + ' counts the strokes on the rail. The crew repeats them until the boat is home.'),
    xp: working ? 9 : 3, apply: a => { a.sound = { mistake: Boolean(missed), result: 'guide' }; } });
  return first + ' ' + notes;
}

function judgment(w, p, s, add) {
  const vacant = seaRecord(w,'roads') || seaRecord(w,'arch');
  const paid = named(s, 'roads') === 'bond';
  const backed = paid || named(s, 'light') === 'order' &&
    (named(s, 'salt') === 'weight' || named(s, 'arch') === 'log');
  const supplied = w.signals.length >= 2 ||
    named(s, 'green') === 'marks' && named(s, 'arch') === 'crew';
  const few = hard(w) ? 2 : 1;
  const result = (key, label, detail, cost, message) => {
    const refund = paid && key !== 'charter';
    const reply = vacant ? ({
      pilot: 'A pupil copies the last lesson into the new book. By nightfall the landing has two crews who can read the bells.',
      commons: 'The cooks turn the customs counter into a bench. The first bowl goes to the hand coming off watch.',
      charter: 'The merchants sign beside the old seal. The first outward cargo pays for a watch to bring the empty boats home.',
    })[key] : s.prior ? renewal[s.prior.ending][key] : message;
    add({
      key, label, cost, reward: refund ? { coin: deposit(w) } : {}, xp: s.prior ? 16 : 36,
      detail: [effects[key][1], detail, refund && 'Customs returns ' + deposit(w) + ' crowns.'].filter(Boolean).join(' '),
      message: refund ? 'Customs returns your deposit. ' + reply : reply, ending: key,
      apply: a => { a.ending = { ending: key, generation: p.story.generation, day: w.day }; },
    });
  };
  result('pilot', 'Give the signals to the pilots', '', {},
    named(s,'arch') === 'crew' ?
      'Soren hands the rope to his first pupil. He puts his coat on slowly, waiting for a call. It never comes. The boat got home without him.' :
      'Soren signs the log over to the pilots. A pupil takes the first watch. Soren takes his first paid day ashore.');
  result('commons', 'Keep a kitchen at every landing', supplied ? 'The island crews cover the food.' : 'Stock the first kitchen.',
    supplied ? {} : { grain: few },
    named(s, 'green') === 'marks' ?
      'The cooks take the first watch. Eleven pear marks hang over the door. A traveller eats without having to give a name.' :
      'The three volunteers set the tables. The cooks and the boat crews alternate watches. Nobody works hungry.');
  result('charter', 'Charge the ships carrying cargo', paid ? 'Customs keeps your deposit of ' + deposit(w) + ' crowns.' : backed ? 'The evidence covers the bond.' : 'Pay the missing bond.',
    backed ? {} : { coin: few + 2 },
    named(s, 'light') === 'order' ?
      'Maud reads her order in public. The merchants pay the crew for the lost freight and hire her to keep a new account.' :
      'The merchants accept the charge. Maud keeps her job. Soren turns down a share in the company and takes his wages in cash.');
  const hearing = s.prior ? '“' + effects[s.prior.ending][0] + '” stays in force until you sign. Who should pay for the next watch?' :
    (vacant ? 'The roll is complete.' : paid ? 'Maud unlocks the customs box.' : 'Maud ticks the fourteenth square.') +
    ' All fourteen made it off the flats. The Tern carried people instead of salt. We still have to pay for the boat and the watches.';
  const witnesses = named(s, 'green') === 'voices' ? ' Three workers read their accounts.' : ' Eleven marks stand in place of names.';
  const tide = named(s, 'salt') === 'gauge' ? ' The high water reached the roofs.' : ' The salt was never aboard.';
  return hearing + witnesses + tide;
}

const ashore = {
  pilot: {
    roads: 'Maud keeps a slate of practice runs beside the customs book. The failures stay on it until the pupil asks for another try.',
    light: 'A new watch is learning to hear the tower from below the cliff. The instructor turns the lamp away before each trial.',
    green: 'Under the vines someone has drawn the five landings in chalk. A long wet line shows where a pupil tried to cut a corner.',
    salt: 'The youngest pilot has set the drum where a person at the pump can reach it without leaving the brake.',
    arch: 'Soren has a place for a second voice at the rail. Some nights he takes the lower seat and lets a pupil bring the boat home.',
  },
  commons: {
    roads: 'The boots are dry and gone. People leave an empty bowl on the same spot if they will be back after supper.',
    light: 'There’s a covered pot in the shelter at the foot of the tower. The first watch carries it up. The last brings it back.',
    green: 'The gardeners have hung a loaf under each line of washing. The workers will find them when they collect their shirts.',
    salt: 'The pump crew eats by the drum now. A long trestle keeps the salt dust out of the soup.',
    arch: 'Soren is teaching the cooks to read the water under the arch. In exchange they’ve given him a standing place for dinner.',
  },
  charter: {
    roads: 'Maud has a smaller book. She writes down what a boat pays for its cargo. The column for passengers has been ruled through.',
    light: 'The first paid watch has brought its own lamp oil. A spare can waits at the foot of the steps.',
    green: 'A notice below the vines lists a price for each crate. The workers have written “No charge for a passenger” across the bottom.',
    salt: 'The clerk weighs the salt within sight of the people who made it. A share of the toll goes straight into the watch purse.',
    arch: 'Merchants keep offering Soren his own ship again. He has asked them for two smaller boats instead.',
  },
};

function panel(w, p, site) {
  if (!coast.includes(site) || !validStraits(w,p)) return null;
  const s = p.straits || fresh(w,p);
  const record = ledger(w,p,s);
  const desk = seaRecord(w,site), account = desk ? papers[site] : accounts[site];
  const actions = [];
  let stage, heading = s.prior ? survey : title, text;
  const add = ({ key, label, detail, message, cost = {}, reward = {}, xp = 0, signal, ending, apply }) => {
    const id = [record,stage,site,key,...Object.entries(cost).map(([k,v]) => k + v)].join('.');
    const disabled = costText(cost, p.bag);
    actions.push({ offer: { id, key, label, detail, cost, reward, xp, disabled }, message, signal, ending, apply });
  };
  if (s.ending) {
    stage = 'after';
    const [name, benefit] = effects[s.ending.ending];
    heading = name;
    text = (desk ? account.again : ashore[s.ending.ending][site]) + ' ' + benefit + bowlReceipt(p.story, site);
    if (p.story.generation > s.ending.generation) {
      add({ key: 'renew', label: 'Survey the five stations', detail: 'Your household can renew or change the terms. Keep the current benefit until signing.',
        message: 'You open the next survey. The crew takes the old agreement out of its case.',
        apply: a => Object.assign(a, fresh(w,p,s.ending,s.raised)) });
    }
  } else if (!named(s, site)) {
    stage = 'record';
    text = !s.prior ? account.first : desk ? account.again : site !== 'roads' ? account.again :
      s.prior.ending === 'pilot' && seaRecord(w,'arch') ? 'The pilots’ school needs a new teacher for the night watch. Who will cover the cost?' :
        renewal[s.prior.ending].desk;
    for (const [key, label, detail, first, again] of account.choices) {
      const cost = key === 'bond' ? { coin: deposit(w) } : {};
      const line = beats(w.seed, site);
      add({ key, label, detail, cost, xp: s.prior ? 3 : 8, message: (s.prior && again ? again : first) + (line ? ' ' + line : ''),
        apply: a => { a.marks.push({ site, key }); } });
    }
  } else if (all(s) && speakingPlace(site)) {
    if (decided(s)) {
      stage = 'sign';
      heading = 'Who keeps the watch?';
      text = judgment(w, p, s, add);
    } else {
      stage = s.sound ? 'repeat' : 'call';
      heading = 'The call in fog';
      text = hearing(w, site, s, add);
    }
  } else {
    stage = 'remember';
    const entry = account.choices.find(([key]) => key === named(s, site));
    text = [entry[s.prior && !desk ? 4 : 3], beats(w.seed, site), seaGoal(w,p).text].filter(Boolean).join(' ');
  }
  if (w.signals.includes(site)) {
    text += s.raised.includes(site) ? ' Your household set this signal. It’s working.' : ' Someone has set the signal here. It’s working.';
  } else if (actions.length < 4) {
    const [key, label, message] = lamps[site];
    add({ key: 'raise', label, detail: 'A permanent signal for every crew. You can decide the account separately.',
      message: desk && site === 'arch' ? 'The bell rings clear. A boat answers from the other side of the arch.' : message,
      xp: 3, cost: { [key]: hard(w) ? 2 : 1 }, signal: site, apply: a => { a.raised.push(site); } });
  }
  return { record, title: heading, speaker: desk ? desk[0].toUpperCase()+desk.slice(1) : voices[site], text, actions };
}

export function seaVisit(w, p, site) {
  const q = panel(w, p, site);
  if (!q) return null;
  const choices = q.actions.map(a => a.offer);
  // Only the three unstaffed stations can have a ticket. Their ordinary
  // menu has at most two readings and one lamp, even during a fresh survey.
  // Keep an existing crossing and its recorded course intact. Even
  // after an office closes the station still has the original papers.
  const slip = bowlTicket(p.story, w.day, site);
  if (slip) {
    const office = closedOffice(p.story, id => gone(w, id));
    if (office) slip.detail = office + ' Keep a copy for your household.';
    choices.push(slip);
  }
  const coat = islandNote(w, p, site, q.record);
  return { title: q.title, speaker: q.speaker, text: q.text, choices, ...(coat ? { coat } : {}) };
}

export function seaChoose(w, p, site, id) {
  const q = panel(w, p, site);
  if (q && typeof id === 'string' && id.startsWith('coat.')) return readIsland(w, p, site, q.record, id);
  if (q && typeof id === 'string' && id.startsWith('bowl.')) {
    if (!p.coasts?.includes(site)) return { ok:false, message:'Land at that station first.' };
    const result = collectTicket(p.story, w.day, site, id);
    const office = closedOffice(p.story, post => gone(w, post));
    if (result.ok && office) result.message = office + ' Your copy is safe. File the papers at your household chest.';
    return result;
  }
  const action = q?.actions.find(a => a.offer.id === id);
  if (!action) return { ok: false, message: 'The watch has changed. Read the current offer ashore.' };
  if (p.coasts && !p.coasts.includes(site)) return { ok:false, message:'Land at that station first.' };
  const { disabled, cost, reward, xp } = action.offer;
  if (disabled) return { ok: false, message: disabled };
  const next = p.straits || fresh(w, p);
  action.apply(next);
  next.updated = w.day;
  p.straits = next;
  const result = { ok: true, title: q.title, message: action.message, cost, reward, xp };
  if (action.signal) result.signal = action.signal;
  if (action.ending) {
    result.ending = action.ending;
    result.title = effects[action.ending][0];
  }
  return result;
}

const fields = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o,k));
const positive = n => Number.isSafeInteger(n) && n > 0;
const sites = a => Array.isArray(a) && a.length <= coast.length &&
  new Set(a).size === a.length && a.every(site => coast.includes(site));
function agreement(a) {
  return fields(a,['ending','day','generation']) && typeof a.ending === 'string' &&
    Object.hasOwn(effects,a.ending) && positive(a.day) && positive(a.generation);
}

export function validStraits(w, p) {
  const g = p?.story?.generation;
  if (!positive(g) || !positive(w?.day) || !Number.isSafeInteger(w.seed) ||
      w.seed < 0 || w.seed > 0xffffffff || !sites(w.signals) ||
      (p.coasts !== undefined && !sites(p.coasts))) return false;
  const s = p.straits;
  if (s === null) return true;
  if (!fields(s, ['generation','started','updated','marks','raised','sound','prior','ending']) ||
      !positive(s.generation) || s.generation > g ||
      !positive(s.started) || !positive(s.updated) || s.started > s.updated || s.updated > w.day ||
      !sites(s.raised) || !s.raised.every(id => w.signals.includes(id)) ||
      !Array.isArray(s.marks) || s.marks.length > coast.length ||
      !s.marks.every(m => fields(m,['site','key']) && coast.includes(m.site) &&
        accounts[m.site].choices.some(([key]) => key === m.key)) || !sites(s.marks.map(m => m.site))) return false;
  if (s.prior !== null && (!agreement(s.prior) || s.prior.generation >= s.generation || s.prior.day > s.started)) return false;
  // Survey marks are private. Another household's signal cannot prove a
  // landing. A prior agreement already required a complete first circuit.
  if (p.coasts && ((s.prior && p.coasts.length !== coast.length) ||
      s.marks.some(m => !p.coasts.includes(m.site)) || s.raised.some(id => !p.coasts.includes(id)))) return false;
  if (!s.prior && !s.marks.length && !s.raised.length) return false;
  if (s.sound !== null && (!all(s) || !fields(s.sound,['mistake','result']) || typeof s.sound.mistake !== 'boolean' ||
      !['', 'own', 'guide'].includes(s.sound.result) || (!s.sound.mistake && !s.sound.result))) return false;
  if (s.ending !== null && (!decided(s) || !agreement(s.ending) || s.ending.day < s.started ||
      s.ending.day > s.updated || s.ending.generation < s.generation || s.ending.generation > g)) return false;
  return true;
}
