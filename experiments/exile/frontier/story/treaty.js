// Thirteen Keys belongs to the room. Its clock advances only at an actual
// dawn. Household plans are public offers of help, never automatic votes.
import { gone, lostPosts, unavailable } from '../absence.js';
import { storyText } from './flood.js';
import { filedMission, publicMission } from './records.js';
import { GOODS } from '../progress.js';
import { conversation as visit, decide as answer, entries as personal } from './inquest.js';
import { CAST, SITES, person } from './people.js';

const TITLE = 'Thirteen Keys';
const homes = ['farm', 'quay', 'both'];
const outcomes = [...homes, 'road'];
const routes = {
  farm: { title: 'The high farms', hill: 13, harbour: 0, host: 'lev',
    needs: ['table', 'field', 'bench'],
    promise: 'Keep the thirteen together. Give the boatwrights a dry workshop.',
    result: 'Thirteen families farm the high ground. The first shed belongs to the boatwrights.' },
  quay: { title: 'The floating street', hill: 0, harbour: 13, host: 'dena',
    needs: ['table', 'berth', 'seeds'],
    promise: 'Keep the thirteen together. Give the growers raised seed beds at the quay.',
    result: 'Thirteen families live on the quay. Seed trays hang above the spray.' },
  both: { title: 'Two shores', hill: 7, harbour: 6, host: 'lev',
    needs: ['table', 'field', 'berth', 'passage'],
    promise: 'Six families by the boats, seven on the hill. Pay for a regular ferry.',
    result: 'Seven households stay high. Six return to the water. The ferry carries people and tools both ways.' },
  road: { title: 'The road south', hill: 0, harbour: 0, host: 'dena', needs: [],
    promise: 'Accept winter work downriver. The carts bring rope back to camp.',
    result: 'The families take paid work downriver. Dena and Lev return with the carts.' },
};
const guests = {
  dena: { id: 'dena', name: 'Dena', role: 'Boatwright', age: 38, sex: 'female', color: '#276063',
    style: 'braid', hair: 2, skin: 2, seed: 183, action: 'idle', task: 'build' },
  lev: { id: 'lev', name: 'Lev', role: 'Farmer', age: 32, sex: 'male', color: '#9c5437',
    style: 'curls', hair: 2, skin: 2, beard: false, seed: 447, action: 'idle', task: 'sow' },
};
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const record = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const exact = (o, keys) => record(o) && Object.keys(o).length === keys.length && keys.every(k => has(o, k));
const nat = x => Number.isSafeInteger(x) && x >= 0;
const stage = w => !w.treaty ? 'waiting' : w.treaty.outcome ? 'settled' :
  w.day >= w.treaty.start + 3 ? 'vote' : 'works';

export function speaker(w, id) {
  if (!has(guests, id)) return null;
  const t = w.treaty, elapsed = t ? w.day - t.start : 0;
  let site = 'hill';
  if (t?.outcome) {
    if (t.outcome === 'road') site = 'camp';
    else if (t.outcome === 'quay' || (t.outcome === 'both' && id === 'dena')) site = 'harbour';
  } else if (id === 'dena' && (elapsed === 1 || elapsed === 2)) site = 'harbour';
  else if (id === 'lev' && elapsed === 1) site = 'mill';
  return { ...guests[id], site };
}

const siteOf = (w, id) => speaker(w, id)?.site ?? CAST.find(c => c.id === id)?.site;
const who = (p, id) => has(guests, id) ? guests[id].name : person(p.story, id).name;
const places = { ...SITES, harbour: 'Long Quay' };
const address = (w, p, id) => who(p, id) + ' at ' + places[siteOf(w, id)];

const sibling = id => id === 'dena' ? 'lev' : 'dena';
export function settlementHistory(w) {
  const outcome = w.treaty?.outcome;
  if (outcome === 'road' && (gone(w, 'dena') || gone(w, 'lev'))) return 'The families took paid work downriver.';
  return outcome ? routes[outcome].result : '';
}

export function settlement(w) {
  const t = w.treaty, o = t?.outcome ? routes[t.outcome] : null;
  return {
    stage: stage(w), start: t?.start ?? 0, until: t ? t.start + 4 : 0, outcome: t?.outcome ?? null,
    hill: o?.hill ?? 0, harbour: o?.harbour ?? 0, speakers: [speaker(w, 'dena'), speaker(w, 'lev')],
    stock: t?.outcome ? { ...t.stock } : null,
  };
}

// Only a surveyed mark can wash away. Recheck public works when the
// journal opens because another crew may have built one since dawn.
function mooring(w) {
  const t = w.treaty;
  if (!t.gale) return 'Secure a berth with one rope' + (w.built.boat ? ', the public boat' : '') + ' or a visit to Long Quay.';
  const method = t.jobs.berth?.method;
  if (method === 'rope') return 'The double mooring held through the flood.';
  if (method === 'boat') return 'The chain held through the flood.';
  const supplies = 'Bring two timber or one rope to Bell Ferry.';
  if (method === 'visit') return 'The storm washed out the mark. ' + supplies +
    (w.built.levee ? ' Or measure behind the levee.' : '');
  return 'The flood hid the waterline. ' + supplies + (w.built.boat ? ' Or use the public boat.' : '');
}

const work = {
  table: { host: 'mara', label: 'Supper', task: 'Fill the pot with 1 flatbread, 2 barley or 1 trout.',
    options: [
      ['bread', 'Break bread into the broth', { bread: 1 }, 'The smallest bowl goes round twice. Lev mends the handle for the next child.'],
      ['barley', 'Put barley on to simmer', { grain: 2 }, 'Dena lifts the lid. “Thick enough for the spoon to stand. Whoever made this has worked a boat.”'],
      ['fish', 'Make a pot of fish soup', { fish: 1 }, 'Lev closes the door. “Now it smells like home. Leave that in here a minute.”'],
    ] },
  field: { host: 'nell', label: 'Tenancy', task: w => 'Fence the paddock with 2 timber or pay 5 crowns in rent.' +
    (w.built.field ? ' You can also share the public field for free.' : ''),
    options: [
      ['fence', 'Fence the lambing paddock', { wood: 2 }, 'The gate swings free. The flock has a pen and the families have the high ground in writing.'],
      ['rent', 'Pay the first rent', { coin: 5 }, 'Five crowns in the hill till. “Once the lease is signed, nobody owes me a day of work.”'],
      ['field', 'Share the public field', {}, 'The other farmers mark each strip with the tenant’s name. No one has to rent it twice.', 'field'],
    ] },
  berth: { host: 'ivo', label: 'Mooring', task: mooring,
    options: [
      ['rope', 'Set a double mooring', { rope: 1 }, 'Two turns round a stone post. Dena could moor the whole street here in a gale.'],
      ['boat', 'Sound the channel by boat', {}, 'A ring lies below the water. The boat crew pulls it clear and fastens a chain.', 'boat'],
      ['piles', 'Mark the channel with piles', { wood: 2 }, 'The hammer sounds all along the river. The posts hold.', 'gale'],
      ['visit', 'Show where the quay dries out', {}, 'The ferryman drives in a depth mark. A storm can wash it out.', 'visit'],
    ] },
  brace: { host: 'ivo', label: 'New depth mark', task: mooring,
    options: [
      ['piles', 'Drive two new piles', { wood: 2 }, 'The broken mark goes into the fire. The new pair stands a full arm above the wet line.'],
      ['rope', 'Lash the posts together', { rope: 1 }, 'One line holds both posts at the new water mark.'],
      ['levee', 'Measure behind the levee', {}, 'Behind the bank the water has gone down. The ferry can land again.', 'levee'],
    ] },
  bench: { host: 'dena', label: 'Workshop', task: w => 'Give Dena 3 timber or 1 iron for a workshop.' +
    (w.built.forge ? ' You can also use the public forge for free.' : ''),
    options: [
      ['sill', 'Frame the dry shed', { wood: 3 }, 'Dena sights along the sill. “I can lay a keel on that.”'],
      ['lock', 'Fit a lock to the tool room', { iron: 1 }, 'Dena locks the door. Opens it. Locks it. “Mine opens it from both sides.”'],
      ['forge', 'Reserve a bay in the forge', {}, 'The smith agrees to leave a bench clear. Dena chalks a curved line across it.', 'forge'],
    ] },
  seeds: { host: 'lev', label: 'Seed beds', task: w => 'Bring Lev 2 barley or 1 barley and 1 yarrow.' +
    (w.built.granary ? ' You can also use the granary for free.' : ''),
    options: [
      ['tray', 'Fill two seed trays', { grain: 2 }, 'Lev props the trays up on old oars. “Even the boatwright likes a garden.”'],
      ['mix', 'Bind the seed bed with roots', { grain: 1, herb: 1 }, 'Lev presses the roots into the bank. They hold the soil when he pours water over it.'],
      ['granary', 'Set aside public seed', {}, 'The granary lends a sample for a high bed. Lev keeps the rest of the seed bag sewn shut.', 'granary'],
    ] },
  passage: { host: 'sefa', label: 'Ferry bond', task: (w, m) => 'Secure a weekly crossing with 1 rope or 4 crowns.' +
    (m.heard === 3 ? ' The siblings offered a free crossing.' : '') + (w.built.bridge ? ' The bridge cart is free.' : ''),
    options: [
      ['line', 'Splice a new ferry line', { rope: 1 }, 'The mill signs over one crossing a week in return for the line.'],
      ['freight', 'Book a berth on the grain boat', { coin: 4 }, 'Four crowns to the mill. The blank place at the head of the boat is theirs every week.'],
      ['oars', 'Register the siblings’ offer', {}, 'Dena will maintain the boat. Lev takes the first crossing. The clerk files the signed offer under a blue knot.', 'letters'],
      ['bridge', 'Book the bridge cart', {}, 'The mill sends a cart over each week. The driver takes passengers for the price of a story.', 'bridge'],
    ] },
};

function needs(t, route) {
  const list = [];
  for (const id of routes[route].needs) {
    if (!t.jobs[id]) list.push(id);
    else if (id === 'berth' && t.jobs.berth.method === 'visit' && t.gale && !t.jobs.brace) list.push('brace');
  }
  return list;
}
const ready = (t, route) => !needs(t, route).length;
// A closed post blocks only unsigned work. Keep the ballot and any
// other crews available, even if the household picked this plan first.
function closedTask(w, pending) {
  const id = pending.find(key => gone(w, work[key].host));
  return id ? work[id].label + ' · Post closed.' : '';
}

function ballots(t) {
  const tally = { farm: 0, quay: 0, both: 0, road: 0 };
  for (const m of Object.values(t.members)) if (m.vote) tally[m.vote]++;
  return tally;
}

// Only the room has every ballot. The viewer needs their own row to
// change a vote, finish a conversation or collect one household letter.
export function treatyView(w, id) {
  const t = w.treaty;
  if (!t) return undefined;
  const members = Object.fromEntries(Object.entries(t.members).map(([who, m]) =>
    [who, who === id ? { ...m } : { plan: m.plan }]));
  const jobs = Object.fromEntries(Object.entries(t.jobs).map(([job, receipt]) => [job, { ...receipt }]));
  return { start: t.start, last: t.last, gale: t.gale, outcome: t.outcome,
    stock: { ...t.stock }, members, jobs, tally: ballots(t) };
}

function finding(t) {
  const count = ballots(t);
  // Both groups get their first choice in a split. Otherwise seven field
  // households outvote six boat households. Travel is their last preference.
  return ['both', 'farm', 'quay', 'road'].filter(id => ready(t, id))
    .reduce((best, id) => count[id] > count[best] ? id : best);
}
const stock = () => ({ grain: 0, fish: 0, rope: 0 });
function produce(w, t) {
  const delta = stock();
  const { hill, harbour } = routes[t.outcome];
  const add = (site, key, n) => {
    const m = w.market[site];
    const amount = Math.min(n, Math.max(0, 48 - m[key]));
    m[key] += amount;
    delta[key] += amount;
  };
  if (hill) add('hill', 'grain', hill === 13 && (w.season !== 'winter' || w.built.granary) ? 2 : 1);
  if (harbour) {
    const rough = w.weather === 'storm' && !w.built.levee;
    const berth = w.market.harbour;
    if (rough && berth.rope > 0 && berth.fish < 48) {
      berth.rope--;
      delta.rope--;
    }
    if (!rough || delta.rope < 0) add('harbour', 'fish', harbour === 13 ? 2 : 1);
  }
  if (!hill && !harbour) add('camp', 'rope', 1);
  t.stock = delta;
}

/** Call once after market production. Multiple notifications of a dawn are harmless. */
export function treatyDawn(w) {
  const t = w.treaty;
  if (!t || t.last >= w.day) return null;
  t.last = w.day;
  if (t.outcome) {
    produce(w, t);
    return null;
  }
  const round = w.day - t.start;
  if (round >= 4) {
    t.outcome = finding(t);
    produce(w, t);
    const result = routes[t.outcome];
    return { site: siteOf(w, result.host), kind: t.outcome === 'road' ? 'cargo' : 'bell', text: result.result };
  }
  if (round === 3) return { site: 'hill', kind: 'bell', text: 'Thirteen Keys · The vote is open at the barn until dawn.' };
  if (!t.gale && w.weather === 'storm' && !w.built.levee) {
    t.gale = w.day;
    return { site: 'crossing', kind: 'rain', text: TITLE + ' · ' + mooring(w) };
  }
  if (round === 1) return { site: 'hill', kind: 'smoke', text: t.jobs.table
    ? 'Thirteen Keys · The crew ate well. Dena has gone to the quay, Lev to the mill.'
    : 'Thirteen Keys · The pot is still empty. Dena has gone to the quay, Lev to the mill.' };
  return null;
}

const bit = { dena: 1, lev: 2 };
const tale = {
  dena: {
    intro: 'Six households want to work the boats again. Lev says a field stays where you put it. I’ve seen what a river does to a field.',
    question: 'Why do you still wear the key?',
    alone: 'It fits my tool chest. That’s under the sand now. Lev wanted us all up on the hill. If we live apart, I’ll keep the ferry in repair.',
    answer: 'It fits my tool chest. That’s under the sand now. I’d go uphill if I could lock my tools away. If we live apart, I’ll keep the ferry in repair.',
    voices: {
      farm: 'Lev gave me a door with a lock on it. First evening I just sat inside and listened to the rain stay out.',
      quay: 'My old bench came up in the net. I cut it into thirteen doorsteps. Lev says I should have made fourteen and kept one.',
      both: 'Every seventh morning I put a new edge on Lev’s sickle. He doesn’t need it done that often. I like to see him.',
      road: 'The southern yard pays a fair wage. I asked for a bench by the door. When Lev comes through with the team I can hear the bells.',
    },
  },
  lev: {
    intro: 'The seven households with seed would stay here. My sister Dena wants the water. I want a floor I can put a sack on without checking it for damp.',
    question: 'Who tied the blue cloth to your key?',
    alone: 'Dena cut that strip from her sleeve. I couldn’t tell the keys apart in the dark. She always said I’d never get in a boat. I’ll row the first crossing for her.',
    answer: 'Dena cut that strip from her sleeve. I couldn’t tell the keys apart in the dark. She thinks I’d never get in a boat. I’ll row the first crossing myself.',
    voices: {
      farm: 'Yesterday the lambs got into the barley. I was halfway through shouting before I realised I had a field to shout about.',
      quay: 'The first green shoot came up this morning. My sister knelt on the cold boards to get a better look. She stayed till breakfast.',
      both: 'I row down with a tool that needs fixing. Dena signs it in and puts a second cup on the table. We’ve got very careful about mending things.',
      road: 'The new farm has a room for seed. All seven names are on the door. I bring the empty bags back up here to fill with rope.',
    },
  },
};
const account = (id, outcome) => guests[id].name + '’s account · “' + storyText(tale[id].voices[outcome]) + '”';
const jobOrder = ['table', 'field', 'berth', 'brace', 'bench', 'seeds', 'passage'];

function unresolved(t, id) {
  if (t.jobs[id]) return false;
  if (id === 'brace') return Boolean(t.gale && t.jobs.berth?.method === 'visit');
  return true;
}
function workAt(w, npc) {
  const t = w.treaty;
  if (w.day === t.start && npc === 'oda' && !t.jobs.table) return 'table';
  return jobOrder.find(id => work[id].host === npc && (id === 'table' || w.day > t.start) && unresolved(t, id));
}

// The river charter sets aside land. Only the shared vote assigns homes.
const highPlots = p => p.story.decisions.land === 'plots' || p.story.endings.river === 'reeds';

function progress(w, p) {
  const t = w.treaty;
  if (!t && highPlots(p)) return { npc: 'oda', optional: true,
    text: 'The hill plots are marked. Thirteen families still need leases or a berth at Long Quay. Ask ' + who(p, 'oda') + ' to start the four days.' };
  if (!t) return { npc: 'oda', text: 'At Lambing Hill thirteen families have four days to find a place. Ask ' +
    who(p, 'oda') + ' when you’re ready to start.', optional: true };
  const m = t.members[p.id];
  if (t.outcome) {
    const route = routes[t.outcome];
    const living = [route.host, sibling(route.host)].filter(id => !gone(w, id));
    const npc = living[0] ?? null;
    let text = settlementHistory(w);
    // This household's signed account outlives the last 24 replies.
    if (m?.letter) text += ' ' + account(m.letter, t.outcome);
    else if (m && npc) text += living.length === 2 ? ' Hear from Dena or Lev.' : ' Hear from ' + guests[npc].name + '.';
    else if (m) text += ' Neither sibling can leave an account.';
    return { npc, text, optional: true, done: !m || Boolean(m.letter) || !npc, title: route.title };
  }
  if (!m) return { npc: 'oda', text: 'The vote closes at dawn on Day ' + (t.start + 4) +
    '. Join at the barn or with a crew on the road.', optional: true };
  if (w.day === t.start) {
    if (!t.jobs.table) return { npc: 'oda', text: 'Feed the families. Bring 1 flatbread, 2 barley or 1 trout to the barn.' };
    const npc = Object.keys(bit).find(id => !(m.heard & bit[id]) && !gone(w, id));
    if (npc) return { npc, text: 'Hear about the keys before ' + who(p, npc) + ' leaves. Work starts at dawn. You can also ask later.' };
    const offer = m.heard === 3 ? 'The siblings offered to run a ferry. ' : '';
    return { npc: 'oda', text: offer + 'Rest at a shelter or keep exploring until work starts tomorrow.' };
  }
  const open = stage(w) === 'vote', pending = needs(t, m.plan);
  if (m.vote) return { npc: 'oda', text: 'You chose ' + routes[m.vote].title + '. You may change your vote at the barn until dawn.', optional: true };
  const closed = closedTask(w, pending);
  if (closed) return { npc: 'oda', text: closed + (open
    ? ' Vote for a ready plan at the barn before dawn.'
    : ' Ask at the barn about other plans. Vote on Day ' + (t.start + 3) + '.') };
  if (pending.length) {
    const next = work[pending[0]];
    const task = typeof next.task === 'function' ? next.task(w, m) : next.task;
    return { npc: next.host, text: task + ' ' + (open
      ? 'Final day. Cast a vote at the barn before dawn.'
      : 'The vote opens on Day ' + (t.start + 3) + '. Other crews can help.') };
  }
  return { npc: 'oda', text: routes[m.plan].title + ' can go ahead. ' +
    (open ? 'Vote before dawn.' : 'Rest until Day ' + (t.start + 3) + ' or help another crew.') };
}

const local = (w, p, ctx) => {
  return { ...ctx, lived: w.lived, deceased: lostPosts(w), settlement: w.treaty?.outcome, straits: p.straits };
};

export function entries(w, p, ctx) {
  const list = personal(w, p, local(w, p, ctx)).flatMap(q => {
    if (!q.npc || q.done || !gone(w, q.npc)) return [q];
    return publicMission(q.id) ? [filedMission(q, who(p, q.npc), SITES[q.site])] : [];
  });
  if (!p.story.opening) return list;
  const goal = progress(w, p);
  const row = { id: 'treaty', title: TITLE, done: false, optional: false, ...goal,
    site: siteOf(w, goal.npc), campaign: w.treaty && !w.treaty.outcome ?
      'Shared · Day ' + (w.day - w.treaty.start + 1) + ' of 4' : 'Shared campaign' };
  if (gone(w, row.npc)) return list;
  if (row.optional) list.push(row);
  else list.unshift(row);
  return list;
}

function restrict(w, p, m, requirement, day = w.day) {
  if (!requirement) return '';
  if (requirement === 'visit') return w.treaty.gale && day >= w.treaty.gale ? 'Floodwater erased the waterline. Use piles or rope.' :
    Array.isArray(p.visited) && p.visited.includes('harbour') ? '' : 'Walk to Long Quay first.';
  if (requirement === 'letters') {
    const missing = Object.keys(bit).filter(id => !(m.heard & bit[id]));
    if (!missing.length) return '';
    if (missing.some(id => gone(w, id))) return 'The missing offer is no longer available. Choose another crossing.';
    return missing.length === 2 ? 'Ask both Dena and Lev about their keys.' :
      'Ask ' + guests[missing[0]].name + ' about the other key.';
  }
  if (requirement === 'gale') return w.treaty.gale && day >= w.treaty.gale ? '' : 'Keep the piles for high water.';
  const level = w.built?.[requirement];
  return nat(level) && level > 0 ? '' : 'The village needs a ' + requirement + '.';
}
function lack(p, cost) {
  const missing = Object.entries(cost).find(([k,n]) => !(p.bag[k] >= n));
  return missing ? 'Bring ' + missing[1] + ' ' + GOODS[missing[0]].name.toLowerCase() + '.' : '';
}
const welcome = () => ({ vote: null, heard: 0, letter: null });
function join(w, p, plan) {
  const t = w.treaty ??= { start: w.day, last: w.day, jobs: {}, members: {},
    gale: 0, outcome: null, stock: stock() };
  t.members[p.id] = { ...welcome(), plan, joined: w.day };
}
function overview(t) {
  return homes.map(id => routes[id].title + ' · ' +
    (ready(t, id) ? 'ready' : needs(t, id).map(k => work[k].label.toLowerCase()).join(', '))).join('. ') + '.';
}
const roleIntro = {
  table: 'Thirteen households in one barn. We can’t send a hungry crew to build. I’ve got the pot and the salt.',
  field: 'Three strips of land above the flood. We need to keep the lambs out. Tenancy is for the household, even when the miller changes.',
  berth: 'The river runs fast against the quay. A waterline tells us where to moor. In a storm I’d rather have a rope.',
  brace: 'There goes the old mark. I won’t sign a landing order until the line holds again.',
  bench: 'Six families here build boats. Give us a dry workshop and we’ll move up the hill with the farmers.',
  seeds: 'I’ve seen wet seed go black overnight. Our seven farming families could live on the quay if we kept the seed above the spray.',
  passage: 'They want a crossing every week. I can write that in the toll book if someone agrees to keep it running.',
};
function stateLine(t) {
  const votes = t.tally ?? ballots(t);
  return outcomes.map(id => routes[id].title + ' ' + votes[id]).join(' · ');
}

function signer(w, viewer, receipt) {
  const { title, story } = w.players[receipt.by];
  if (story.generation === receipt.generation) return title;
  // A family's own book names its former signers. Keep the same boundary
  // when a conversation is read from the room or from a private update.
  const entry = viewer.id === receipt.by && story.lineage?.find(row => row.generation === receipt.generation);
  return entry?.name || 'An earlier household';
}

function hearing(w, p, npc) {
  const guest = has(guests, npc);
  if (!guest && !['oda', 'mara', 'ivo', 'nell', 'sefa'].includes(npc)) return null;
  const s = p.story, t = w.treaty, m = t?.members[p.id], actions = [];
  const scene = text => ({ text, actions });
  const add = (key, label, detail, apply, { xp = 0, cost = {}, disabled = '', job = '' } = {}) => {
    // A signature spends only this household's turn. Two crews can complete
    // different jobs concurrently. The same job disappears for both on receipt.
    const id = ['treaty', w.day, t?.start || 0, p.id, s.turn, npc, job, key].join('.');
    actions.push({ id, key, label, detail, xp, cost, reward: {}, disabled: disabled || lack(p, cost), apply, job });
  };
  if (!s.opening) return guest ? scene(tale[npc].intro + ' Speak to the carter at Greywood first.') : null;
  if (t?.outcome) {
    if (!guest && npc !== 'oda') return null;
    const note = guest ? tale[npc].voices[t.outcome] : settlementHistory(w);
    const alone = guest && gone(w, sibling(npc));
    if (guest && m && !m.letter) {
      const didWork = Object.values(t.jobs).some(job => job.by === p.id);
      const detail = 'One letter for the household.' + (alone ? '' : ' Both siblings will still speak with you.');
      add('letter', 'Keep ' + guests[npc].name + '’s account', detail, () => {
        m.letter = npc;
        return note;
      }, { xp: m.vote || didWork ? 28 : 8 });
    }
    if (guest) return scene(alone ? account(npc, t.outcome) : storyText(note));
    const morning = [t.stock.grain && '+' + t.stock.grain + ' barley at the hill',
      t.stock.fish && '+' + t.stock.fish + ' trout at the quay',
      t.stock.rope === 1 && '+1 rope at camp', t.stock.rope === -1 && '1 rope used at the quay'].filter(Boolean);
    return scene(note + ' ' + stateLine(t) + '. ' + (morning.length ? 'This dawn · ' + morning.join(', ') + '.' :
      'No extra stock this dawn.'));
  }
  if (!m) {
    if (!t && npc !== 'oda') return guest ? scene(tale[npc].intro + ' Ask ' + who(p, 'oda') + ' about the barn.') : null;
    for (const id of homes) {
      const route = routes[id];
      add(id, (t ? 'Help with ' : 'Start with ') + route.title.toLowerCase(), route.promise, () => {
        join(w, p, id);
        return 'You joined the crew for ' + route.title.toLowerCase() + '. You can still help other crews.';
      });
    }
    return scene(!t ?
      (highPlots(p) ? 'Those stakes mark the plots. Nobody’s signed a lease yet. ' : '') +
      'The families can stay in my barn for four more days. Dena speaks for six households, Lev for seven. Choosing a crew starts the clock. You can help any crew and vote for any ready plan. Vote on Day ' +
        (w.day + 3) + '. The families leave at dawn on Day ' + (w.day + 4) + ' if no place is ready.' :
      'We decide at dawn on Day ' + (t.start + 4) + '. Pick a crew to help. You can still vote for another plan. ' + overview(t));
  }

  if (guest && !(m.heard & bit[npc])) {
    const open = !t.jobs.passage && !gone(w, 'sefa') && (m.heard || !gone(w, sibling(npc)));
    const detail = !open ? 'Hear the story behind the key.' :
      m.heard ? 'Hear the second offer for a free weekly crossing.' :
        'Hear the first of two offers for a free weekly crossing.';
    add('key', tale[npc].question, detail, () => {
      m.heard |= bit[npc];
      const answer = gone(w, sibling(npc)) ? tale[npc].alone : tale[npc].answer;
      return answer + (open && m.heard === 3 ? ' Take both offers to the toll clerk.' : '');
    }, { xp: 2 });
  }
  if (npc === 'oda' && stage(w) === 'vote') {
    for (const route of outcomes) {
      const lacking = needs(t, route);
      const disabled = m.vote === route ? 'Your current vote.' :
        closedTask(w, lacking) || (lacking.length ? 'Finish ' + work[lacking[0]].label.toLowerCase() + ' with ' +
          address(w, p, work[lacking[0]].host) + '.' : '');
      add(route, routes[route].title, routes[route].promise, () => {
        m.vote = route;
        return 'Your household chose ' + routes[route].title + '. ' + stateLine(t) + '. Changes close at dawn.';
      }, { disabled });
    }
    return scene(stateLine(t) + '. One vote per household. Change it until dawn. Ties and silence go to the families. They favour two shores, then the high farms, then the quay.');
  }
  const id = workAt(w, npc);
  if (id) {
    const job = work[id];
    for (const [method, label, cost, text, requirement] of job.options) {
      if (requirement === 'gale' && !t.gale) continue;
      if (requirement === 'visit' && t.gale) continue;
      const weather = id === 'berth' && method === 'visit' ? ' A storm can wash out this mark before the vote.' :
        id === 'berth' && ['rope', 'boat'].includes(method) ? ' This mooring holds in a storm before the vote.' : '';
      add(method, label, job.label + ' · Shared by all crews.' + weather, () => {
        t.jobs[id] = { by: p.id, generation: s.generation, method, day: w.day };
        if (cost.coin) w.market[id === 'field' ? 'hill' : 'mill'].coin += cost.coin;
        if (method === 'oars' && (gone(w, 'dena') || gone(w, 'lev')))
          return 'The crews honour both offers. The clerk files them under a blue knot.';
        return text;
      }, { xp: 12, job: id, cost: { ...cost }, disabled: restrict(w, p, m, requirement) });
    }
    return scene(roleIntro[id]);
  }
  if (npc === 'mara' || npc === 'oda') {
    for (const route of homes) if (route !== m.plan) {
      add('crew-' + route, 'Help with ' + routes[route].title.toLowerCase(), routes[route].promise, () => {
        m.plan = route;
        return 'You switched crews to help with ' + routes[route].title.toLowerCase() + '.';
      });
    }
    const readyBy = t.start + 3;
    const supper = t.jobs.table ? signer(w, p, t.jobs.table) + ' provided supper. ' : '';
    return scene(supper + 'Your crew · ' + routes[m.plan].title + '. ' + overview(t) + ' Vote at the barn on Day ' + readyBy + '.');
  }
  if (guest) {
    const done = t.jobs[npc === 'dena' ? 'bench' : 'seeds'];
    const message = done ? signer(w, p, done) + ' helped us get ready. The vote will decide where we live.' : tale[npc].intro;
    return scene(message + (w.day === t.start ? ' Work starts tomorrow.' : ''));
  }
  const receipt = jobOrder.find(key => work[key].host === npc && t.jobs[key]);
  return receipt ? scene(work[receipt].label + ' is ready. ' + signer(w, p, t.jobs[receipt]) + ' saw to it. ' + overview(t)) : null;
}

// A sleeping speaker can hear a vote or a piece of unfinished work.
// A completed job or a change of crew alone does not warrant waking them.
export function beforeVote(w, p, npc, choice) {
  const t = w.treaty;
  if (!t || t.outcome || w.day !== t.start + 3 || !p.story.opening) return false;
  const h = hearing(w, p, npc);
  return !!h?.actions.some(a => !a.key.startsWith('crew-') && (choice === undefined || choice === a.id));
}

export function conversation(w, p, npc, ctx, topic) {
  if (gone(w, npc)) return visit(w, p, npc, { ...local(w, p, ctx), record: true }, topic);
  if (unavailable(w, npc)) return null;
  const guest = speaker(w, npc);
  if (guest && ctx.site && ctx.site !== guest.site) return null;
  let ordinary = guest ? null : visit(w, p, npc, local(w, p, ctx), topic);
  const memory = w.postTraffic?.[npc]?.memory;
  if (ordinary && memory) {
    const topics = [...ordinary.topics, { id: 'memory', label: memory.title }];
    ordinary = topic === 'memory'
      ? { ...memory, speaker: ordinary.speaker, topic, topics, choices: [] }
      : { ...ordinary, topics };
  }
  if (!guest && !ordinary) return null;
  const h = hearing(w, p, npc);
  if (!h) return ordinary;
  const topics = [...(ordinary?.topics ?? []), { id: 'treaty', label: TITLE }];
  const priority = w.treaty?.members[p.id] && !w.treaty.outcome && progress(w, p).npc === npc;
  if (ordinary && topic !== 'treaty' && (topic || !priority)) return { ...ordinary, topics };
  return { title: TITLE, speaker: who(p, npc), text: h.text, topic: 'treaty', topics,
    choices: h.actions.map(({ apply, job, ...offer }) => offer) };
}

const refuse = message => ({ ok: false, message });
export function decide(w, p, npc, choice, ctx) {
  if (gone(w, npc)) return answer(w, p, npc, choice, { ...local(w, p, ctx), record: true });
  if (unavailable(w, npc)) return refuse('They’re resting. Try again later.');
  if (typeof choice !== 'string' || !choice.startsWith('treaty.')) {
    if (has(guests, npc)) return refuse('Check the family’s current plans.');
    return answer(w, p, npc, choice, local(w, p, ctx));
  }
  const s = p.story;
  if (ctx.day !== w.day || ctx.day < s.day || !ctx.site || ctx.site !== siteOf(w, npc))
    return refuse('Find the speaker before answering.');
  const offer = hearing(w, p, npc)?.actions.find(o => o.id === choice);
  if (!offer || offer.disabled) return refuse(offer?.disabled || 'The crews have moved on. Read the current offer.');
  const { xp, cost, reward } = offer;
  const plan = w.treaty?.members[p.id]?.plan;
  const message = offer.apply();
  s.turn++;
  s.day = w.day;
  const result = { ok: true, title: TITLE, message, xp, cost, reward, topic: 'treaty', campaign: null, ending: null };
  // Keep the decision in the receipt. The next job can change as a party reads it.
  if (plan !== w.treaty.members[p.id]?.plan) result.changedCrew = true;
  if (offer.key === 'letter') {
    // A letter can outlast both witnesses. Keep its replay text intact.
    result.message = storyText(message);
    s.history.unshift({ day: s.day, generation: s.generation, npc, title: routes[w.treaty.outcome].title,
      text: message, speaker: who(p, npc) });
    s.history.length = Math.min(s.history.length, 24);
  }
  if (offer.job) result.signal = { site: ctx.site, kind: offer.job === 'table' ? 'smoke' : 'cargo',
    text: p.title + ' · ' + work[offer.job].label + ' ready' };
  return result;
}

/** The ballot cannot spend another player's property. Only a valid receipt
 * makes a project count. Preserve signed jobs even if the household leaves. */
function validWork(w, t, id, receipt) {
  if (!has(work, id) || !exact(receipt, ['by', 'generation', 'method', 'day']) || !has(t.members, receipt.by) ||
      !nat(receipt.generation) || !receipt.generation || !nat(w.players[receipt.by]?.story?.generation) ||
      receipt.generation > w.players[receipt.by].story.generation ||
      !nat(receipt.day) || receipt.day < t.members[receipt.by].joined || receipt.day > w.day ||
      receipt.day >= t.start + 4 || (id !== 'table' && receipt.day === t.start)) return false;
  const method = work[id].options.find(([name]) => name === receipt.method);
  if (!method) return false;
  if (id === 'brace' && (!t.gale || receipt.day < t.gale || t.jobs.berth?.method !== 'visit')) return false;
  // Buildings and recorded visits persist. Check a washed-out survey against
  // the day it was signed, then require bracing before a new ballot.
  return !restrict(w, w.players[receipt.by], t.members[receipt.by], method[4], receipt.day);
}
function validStock(t) {
  const d = t.stock;
  if (!exact(d, ['grain', 'fish', 'rope']) || !nat(d.grain) || !nat(d.fish) ||
      !Number.isSafeInteger(d.rope)) return false;
  if (!t.outcome) return !d.grain && !d.fish && !d.rope;
  const { hill, harbour } = routes[t.outcome];
  if (d.grain > Math.ceil(hill / 7) || d.fish > Math.ceil(harbour / 7)) return false;
  if (t.outcome === 'road') return d.rope === 0 || d.rope === 1;
  return d.rope === 0 || (d.rope === -1 && d.fish > 0);
}
export function validTreaty(w) {
  const t = w.treaty;
  if (t === undefined) return true;
  if (!exact(t, ['start', 'last', 'members', 'jobs', 'gale', 'outcome', 'stock']) ||
      !nat(t.start) || !t.start || t.start > w.day || t.last !== w.day ||
      !nat(t.gale) || (t.gale && (t.gale <= t.start || t.gale > w.day || t.gale > t.start + 2)) ||
      !record(t.members) || !record(t.jobs)) return false;
  const closed = w.day >= t.start + 4;
  if (closed ? !outcomes.includes(t.outcome) : t.outcome !== null) return false;
  const members = Object.entries(t.members);
  if (!members.length || members.length > 6 || !validStock(t)) return false;
  for (const [id, m] of members) {
    if (!has(w.players, id) || !exact(m, ['plan', 'vote', 'heard', 'letter', 'joined']) ||
        !homes.includes(m.plan) || !nat(m.joined) || m.joined < t.start || m.joined >= t.start + 4 ||
        m.joined > w.day || !nat(m.heard) || m.heard > 3 ||
        (m.letter !== null && (!closed || !has(guests, m.letter))) ||
        (m.vote !== null && (w.day < t.start + 3 || !outcomes.includes(m.vote)))) return false;
  }
  if (!members.some(([, m]) => m.joined === t.start)) return false;
  for (const [id, job] of Object.entries(t.jobs)) if (!validWork(w, t, id, job)) return false;
  if (members.some(([, m]) => m.vote && !ready(t, m.vote))) return false;
  return !closed || finding(t) === t.outcome;
}
