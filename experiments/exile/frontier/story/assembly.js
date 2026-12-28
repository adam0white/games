import { fnv1a } from '../../../kit/seed.js';
import { benefits } from './house.js';
import { person } from './people.js';
import { CAMPAIGNS, hard, option, topic } from './scenes.js';

// Open only after a charter. Its first dispute follows the actual law the player
// chose. Later disputes mix those consequences with ordinary valley business.
const cases = {
  commons: ['nell', 'The night shift', 'The oven closes before the last shift comes off the river. By then even the heels are gone.',
    ['trade', 'Buy a second bake'], ['fish', 'Feed the crews at the dock'],
    'A warm loaf waits for every night worker.', 'The crew shared one loaf among six.'],
  seed: ['oda', 'Two kinds of wheat', 'The early crop ripened all at once. The late crop failed. Nobody wants to swap half their seed now.',
    ['harvest', 'Fill the gap from the fields'], ['trade', 'Exchange the surplus upriver'],
    'Every barn has two kinds of seed again.', 'The low farms plant a single crop this year.'],
  scales: ['tam', 'A light pound', 'The scale in the yard weighs true. The little one in the shop takes a thumb of flour off every load.',
    ['trade', 'Check the receipts'], ['craft', 'Make a set of test weights'],
    'The shop refunds every short measure.', 'The carters pay for flour they never received.'],
  ferries: ['ivo', 'A passenger in a coat', 'A merchant put a coat on a bale of wool and asked for free passage. Now all the traders want the same deal.',
    ['trade', 'Agree a freight price'], ['fish', 'Bring in a crew of witnesses'],
    'Passengers keep their free rides. The bale pays full fare.', 'The boat crew work a day without pay.'],
  spans: ['mara', 'The disappearing road', 'Someone keeps taking the white markers for kitchen steps. Last night a driver rode straight into a ditch.',
    ['craft', 'Make marker posts'], ['harvest', 'Bring fresh timber to the crews'],
    'The road is visible even by moonlight.', 'A second cart needs a wheel.'],
  reeds: ['ren', 'The empty garden', 'The new houses are above the flood. Their gardens are under it. The pantry is down to onions.',
    ['fish', 'Start a fish market'], ['trade', 'Find a food supplier'],
    'Everyone has a full basket by supper.', 'The first harvest goes to feed the new houses.'],
  assembly: ['sefa', 'The fourteenth chair', 'A new family has come down from the hills. All thirteen speakers say they’re welcome. Nobody will stand up.',
    ['craft', 'Fit another bench'], ['trade', 'Hire the market hall'],
    'The new family takes the first speaking turn.', 'A family waits outside for an entire hearing.'],
  compact: ['mara', 'A sealed complaint', 'The fund paid for two timber roofs. I’ve seen one roof and an expensive pair of boots.',
    ['trade', 'Trace the payments'], ['harvest', 'Replace the missing timber'],
    'Two roofs, both paid for. The boots go back.', 'One family puts up a canvas roof.'],
  reign: ['oda', 'A vote in the rain', 'The vote on your term is today. The dock hands can’t leave their posts. Some say you planned it that way.',
    ['fish', 'Free the dock crews'], ['craft', 'Make a travelling ballot box'],
    'The votes arrive in time. Your term continues.', 'The vote has to be held again.'],
  winter: ['ren', 'A lamp on the ice', 'Somebody left a lamp out on the river. A second appeared beside it. Now I can hear a dog barking.',
    ['craft', 'Make a rescue sled'], ['fish', 'Sound a passage'],
    'Two skaters and a wet dog sleep by the hearth.', 'The skaters get home on their own. The sled goes under.'],
  roofs: ['tam', 'The wrong tiles', 'Six carts of roof tiles came down the road. They’re all the wrong size. I can’t send them back in this rain.',
    ['craft', 'Cut the tiles to fit'], ['trade', 'Exchange the load'],
    'The next shower finds every room dry.', 'The hall smells of wet wool for a month.'],
  fair: ['mara', 'A quiet fair', 'The street is full of stalls. Nobody can hear the auctioneer over the geese.',
    ['trade', 'Take written bids'], ['harvest', 'Draw the flock into the fields'],
    'The auction runs late. One goose sells twice.', 'The carters leave with half their loads unsold.'],
  wash: ['ivo', 'Upstream washing', 'A cart tipped over on the bank. The river is full of other people’s shirts.',
    ['fish', 'Cast a net for the washing'], ['craft', 'Put up drying lines'],
    'Two hundred shirts dry on a single line.', 'A family finds a new wardrobe downriver.'],
};

const verbs = { trade: 'Trade', harvest: 'Gather', craft: 'Craft', fish: 'Fish' };
const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times';
function get(stats, stat) {
  const count = Number.isSafeInteger(stats[stat]) ? stats[stat] : 0;
  // A buyer may take up a player's posted offer while the seller is away.
  return stat === 'trade' ? Math.max(0, count - (stats.passiveTrade || 0)) : count;
}
// Fishing already counts as one harvest in the host. Do not charge it twice.
const total = stats => get(stats, 'harvest') + get(stats, 'craft') + get(stats, 'trade') + get(stats, 'build');
const first = { support: 2, day: 0, round: 0, post: '', last: '', result: '' };
const scene = (stage, npc, title, text, choices) => topic('assembly', stage, npc, 'Assembly', title, text, choices);

function select(s, c, council) {
  const pool = CAMPAIGNS.map(x => s.endings[x.id]).filter(Boolean);
  if (council.round) pool.push('roofs', 'fair', String(c.season).toLowerCase() === 'winter' ? 'winter' : 'wash');
  const choices = pool.filter(k => k !== council.last && !c.deceased.includes(cases[k][0]));
  if (!choices.length) return null;
  return choices[fnv1a([s.seed, s.generation, council.round]) % choices.length];
}

function terms(c, key, index, helped) {
  const [who, , , left, right] = cases[key], strict = index === 2;
  const [job, label] = index === 0 ? left : right;
  const count = hard(c) ? 3 : 2;
  const goals = strict ? { [left[0]]: 1, [right[0]]: 1 } : { [job]: count };
  const budget = strict ? 2 : count + (c.difficulty === 'hearth' ? 4 : hard(c) ? 1 : 2);
  const aid = helped && !strict;
  if (aid) goals[job]--;
  return { who, label, strict, goals, budget, aid };
}

function plan(s, c, key, index) {
  const {who, label, strict, goals, budget, aid} = terms(c,key,index,s.ties[cases[key][0]]?.help);
  const goal = Object.entries(goals).map(([k, n]) => verbs[k] + ' ' + times(n)).join(' + ');
  const detail = goal + ' in ' + budget + ' shifts.' + (aid ? ' Your friend covers one task.' : '');
  const start = Object.fromEntries(Object.keys(goals).map(k => [k, get(c.stats, k)]));
  return option(String(index), strict ? 'Challenge · do both alone' : label, detail,
    detail + ' Report to ' + person(s, who).name + ' before spending another shift.', {
      apply: a => { a.pledge = { key, strict, goals, budget, start, work: total(c.stats) }; },
    });
}

const record = value => value && typeof value === 'object' && !Array.isArray(value);
const nat = n => Number.isSafeInteger(n) && n >= 0;
const fields = (o, keys) => record(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o,k));

export function validAssembly(s, stats) {
  const a = s.council, p = s.pledge;
  if (a === null && p === null) return true;
  const laws = Object.values(s.endings);
  if (!s.opening || !laws.length) return false;
  const known = (key, round) => laws.includes(key) || round > 1 && ['roofs','fair','winter','wash'].includes(key);
  if (a !== null && (!fields(a,['support','day','round','post','last','result']) ||
      !nat(a.day) || !nat(a.round) || !a.round || a.round > a.day || a.day > s.day ||
      !known(a.last, a.round) || !nat(a.support) || a.support > 4 || a.support < 2 - a.round ||
      !['','trade','harvest','craft','guard','rest'].includes(a.post) ||
      (a.post && (!a.support || a.round < 5 - a.support)) ||
      typeof a.result !== 'string' || !a.result || a.result.length > 512)) return false;
  if (p === null) return true;
  const prior = a || first;
  if (!fields(p,['key','strict','goals','budget','start','work']) || !nat(p.work) ||
      !known(p.key, prior.round + 1) || p.key === prior.last || prior.day >= s.day ||
      (prior.support === 4 && !prior.post)) return false;

  // A friend may have offered to help after the player accepted. In that
  // case the original, full task still stands. Never invent a discount.
  const help = s.ties[cases[p.key][0]]?.help ? [false,true] : [false];
  return help.some(aid => [0,1,2].some(i => {
    const { strict, goals, budget } = terms(s, p.key, i, aid);
    const keys = Object.keys(goals);
    return strict === p.strict && budget === p.budget && fields(p.goals,keys) && fields(p.start,keys) &&
      keys.every(k => p.goals[k] === goals[k] && nat(p.start[k]) && (!stats || p.start[k] <= get(stats,k))) &&
      keys.reduce((sum,k) => sum + p.start[k], 0) <= p.work && (!stats || p.work <= total(stats));
  }));
}

function status(p, c) {
  const used = Math.max(0, total(c.stats) - p.work), remaining = p.budget - used;
  let short = 0;
  const labels = Object.entries(p.goals).map(([key, n]) => {
    const done = Math.min(n, Math.max(0, get(c.stats, key) - p.start[key]));
    short += n - done;
    return verbs[key] + ' ' + done + '/' + n;
  });
  const late = short > remaining;
  labels.push(late ? 'The crew moved on.' : remaining + (remaining === 1 ? ' shift left.' : ' shifts left.'));
  return { text: labels.join(' · '), late, met: !short && !late };
}

export function assemblyEntry(s, c) {
  const p = s.pledge;
  if (!p) return null;
  const [id, title] = cases[p.key], who = person(s, id), progress = status(p, c);
  if (c.deceased.includes(id)) return { id: 'assembly', title, site: 'camp', npc: 'home', done: false, campaign: 'Assembly',
    text: progress.text + ' File the case at the household chest.' };
  return { id: 'assembly', title, text: progress.text + ' Report to ' + who.name + '.',
    site: who.site, npc: id, done: false, campaign: 'Assembly' };
}

function settle(s, c, key, label, outcome, change, extra = {}) {
  const old = s.council || first;
  const support = Math.max(0, Math.min(4, old.support + change));
  const result = outcome + ' Support ' + support + '/4.' + (support === 0 && old.post ? ' Your adviser stands down.' : '');
  return option(key, label, change > 0 ? 'Gain support.' : change ? 'Lose one vote of support.' : 'Retain support.', result, {
    ...extra, apply: a => {
      a.council = { support, day: c.day, round: old.round + 1, post: support ? old.post : '', last: s.pledge.key, result };
      a.pledge = null;
    },
  });
}

function report(s, c, npc) {
  const [id, title, , , , success, failure] = cases[s.pledge.key], progress = status(s.pledge, c);
  const filed = c.deceased.includes(id) && npc === 'home';
  const personHere = id === npc || filed;
  if (filed && !progress.met) return scene('filed', npc, title, 'The post has closed. ' + progress.text, [
    settle(s, c, 'release', 'Close the case', 'The assembly releases you from your promise.', 0),
  ]);
  if (!personHere && npc !== 'home') return null;
  if (personHere && progress.met) {
    const n = s.pledge.strict ? 2 : 1;
    return scene('report', npc, title, 'You kept your promise. ' + success, [
      settle(s, c, 'fee', 'Take the agreed wage', success, n, { xp: 3, reward: { coin: 3 * n }, signal: 'cheer' }),
      settle(s, c, 'share', 'Share the wage with the crew', success, n + 1, { xp: 3, signal: 'cheer' }),
    ]);
  }
  const giveUp = settle(s, c, 'withdraw', progress.late ? 'Acknowledge the loss' : 'Withdraw from the case', failure, -1);
  if (personHere && progress.late) return scene('late', npc, title, failure + ' We could use supplies for the next shift.', [
    settle(s, c, 'repair', 'Cover the next crew’s meal', 'The next shift eats on your account.', 0, { cost: { grain: hard(c) ? 3 : 2 } }),
    giveUp,
  ]);
  return scene('underway', npc, title, progress.text + (personHere ? ' Gather, fish, trade, craft or build. Each costs a shift.' :
    ' Visit ' + person(s, id).name + ' to settle the case.'), progress.met ? [] : [giveUp]);
}

export function assembly(s, c, npc) {
  if (s.pledge) return report(s, c, npc);
  if (npc !== 'home' || !Object.keys(s.endings).length) return null;
  const council = s.council || first;
  if (council.support === 4 && !council.post) {
    const ranks = benefits(s);
    return scene('adviser', npc, 'All four votes', 'Appoint an adviser. They serve until support falls to zero or you hand over the household.',
      Object.keys(ranks).filter(k => ranks[k] < 3).map(rank => option(rank, 'Appoint for ' + rank, '+1 ' + rank,
        'The assembly seconds a worker to your household.', { apply: a => { a.council.post = rank; } })));
  }
  if (c.day <= council.day) return scene('closed', npc, 'The assembly rises',
    council.result + ' A new case opens on day ' + (council.day + 1) + '.', []);
  const key = select(s, c, council);
  if (!key) return null;
  const [, title, text] = cases[key];
  return scene('hear-' + key, npc, title,
    text + ' One shift per gather, catch, trade, craft or build. Travel and rest are free. Support ' + council.support + '/4.',
    [0, 1, 2].map(i => plan(s, c, key, i)));
}
