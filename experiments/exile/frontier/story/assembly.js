import { fnv1a } from '../../../kit/seed.js';
import { supplies } from './supplies.js';
import { benefits, rankEffect } from './house.js';
import { person } from './people.js';
import { CAMPAIGNS, hard, option, topic } from './scenes.js';

// Open only after a charter. Its first dispute follows the actual law the player
// chose. Later disputes mix those consequences with ordinary valley business.
const cases = {
  commons: ['nell', 'The night shift', 'The river crew comes in after the bakery closes. Last night they went home hungry.',
    ['trade', 'Buy a second bake'], ['fish', 'Feed the crews at the dock'],
    'A warm loaf waits for every night worker.', 'The crew shared one loaf among six.'],
  seed: ['oda', 'Two kinds of wheat', 'The early crop ripened all at once. The late crop failed. Nobody wants to swap half their seed now.',
    ['harvest', 'Fill the gap from the fields'], ['trade', 'Exchange the surplus upriver'],
    'Every barn has two kinds of seed again.', 'The low farms plant a single crop this year.'],
  scales: ['tam', 'A light pound', 'The large scale weighs true. The shop’s small scale shows too much, so customers get less flour than they pay for.',
    ['trade', 'Check the receipts'], ['craft', 'Make a set of test weights'],
    'The shop refunds every short measure.', 'The carters pay for flour they never received.'],
  ferries: ['ivo', 'A passenger in a coat', 'A merchant put a coat on a bale of wool and asked for free passage. Now all the traders want the same deal.',
    ['trade', 'Agree a freight price'], ['fish', 'Bring in a crew of witnesses'],
    'Passengers keep their free rides. The bale pays full fare.', 'The boat crew work a day without pay.'],
  spans: ['mara', 'The disappearing road', 'Someone keeps taking the white markers for kitchen steps. Last night a driver rode straight into a ditch.',
    ['craft', 'Make marker posts'], ['harvest', 'Bring fresh timber to the crews'],
    'The road is visible even by moonlight.', 'A second cart needs a wheel.'],
  reeds: ['ren', 'The empty garden', 'Families on the new plots still need food. The gardens below the flood line cannot feed everyone yet.',
    ['fish', 'Start a fish market'], ['trade', 'Find a food supplier'],
    'Everyone has a full basket by supper.', 'The first harvest goes to feed the new houses.'],
  assembly: ['sefa', 'The fourteenth chair', 'A family came down from the hills to ask for a seat. All thirteen speakers say they’re welcome. Every chair is taken.',
    ['craft', 'Fit another bench'], ['trade', 'Hire the market hall'],
    'The new family takes the first speaking turn.', 'A family waits outside for an entire hearing.'],
  compact: ['mara', 'A sealed complaint', 'The fund paid for two timber roofs. I’ve seen one roof and an expensive pair of boots.',
    ['trade', 'Trace the payments'], ['harvest', 'Replace the missing timber'],
    'Two roofs, both paid for. The boots go back.', 'One family puts up a canvas roof.'],
  reign: ['oda', 'A vote in the rain', 'The town is voting on your work as head of the watch. The dock hands can’t leave their posts. Some say you planned it that way.',
    ['fish', 'Free the dock crews'], ['craft', 'Make a travelling ballot box'],
    'The votes arrive in time. Your term continues.', 'The vote has to be held again.'],
  winter: ['ren', 'A lamp on the ice', 'Someone saw two people on the river ice with a dog. They haven’t come back. Can you help me reach them?',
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

// Keep the first campaign's shift budget. A new household chooses a
// particular delivery. Equipment and existing stock are fair preparation.
// Only handing over those supplies at the desk can settle the case.
const goodNames = { grain:'barley', wood:'timber', stone:'stone', fish:'trout', iron:'iron', herb:'yarrow',
  bread:'flatbread', wool:'wool', rope:'rope' };
function bill(c, key, index, helped) {
  const { left, right } = supplies[key];
  const { who, strict, budget, aid } = terms(c, key, index, helped);
  const [item, label] = index === 0 ? left : right;
  const goods = strict ? { [left[0]]:2, [right[0]]:2 } : { [item]:(hard(c) ? 3 : 2) - (aid ? 1 : 0) };
  return { who, label, strict, goods, budget, aid };
}
const need = goods => Object.entries(goods).map(([k,n])=>n+' '+goodNames[k]).join(' and ');
function promise(s, c, key, index) {
  const { who, label, strict, goods, budget, aid } = bill(c, key, index, s.ties[cases[key][0]]?.help);
  const name = person(s, who).name;
  const time = budget+' shifts';
  const help = aid ? ' '+name+' supplies one more.' : '';
  return option(String(index), strict ? 'Challenge · do both' : label,
    'Deliver to '+name+' · '+time+'.'+help,
    'You promised '+name+' '+need(goods)+'. You have '+time+'.'+help, {
      promise:goods, apply:a=>{ a.pledge={ key, strict, goods:{...goods}, budget, work:total(c.stats) }; },
    });
}

function plan(s, c, key, index) {
  if (c.lived === 1) return promise(s, c, key, index);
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

export function validAssembly(s, stats, lived) {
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
  const delivery=record(p) && Object.hasOwn(p,'goods');
  if (lived !== undefined && lived !== delivery) return false;
  if (!fields(p,delivery?['key','strict','goods','budget','work']:['key','strict','goals','budget','start','work']) || !nat(p.work) ||
      !known(p.key, prior.round + 1) || p.key === prior.last || prior.day >= s.day ||
      (prior.support === 4 && !prior.post)) return false;

  // A friend may have offered to help after the player accepted. In that
  // case the original, full task still stands. Never invent a discount.
  const help = s.ties[cases[p.key][0]]?.help ? [false,true] : [false];
  return help.some(aid => [0,1,2].some(i => {
    if (delivery) {
      const { strict, goods, budget } = bill(s, p.key, i, aid);
      const keys=Object.keys(goods);
      return strict===p.strict && budget===p.budget && fields(p.goods,keys) &&
        keys.every(k=>goods[k]===p.goods[k]) && (!stats || p.work<=total(stats));
    }
    const { strict, goals, budget } = terms(s, p.key, i, aid);
    const keys = Object.keys(goals);
    return strict === p.strict && budget === p.budget && fields(p.goals,keys) && fields(p.start,keys) &&
      keys.every(k => p.goals[k] === goals[k] && nat(p.start[k]) && (!stats || p.start[k] <= get(stats,k))) &&
      keys.reduce((sum,k) => sum + p.start[k], 0) <= p.work && (!stats || p.work <= total(stats));
  }));
}

function status(p, c) {
  const used = Math.max(0, total(c.stats) - p.work), remaining = p.budget - used;
  if (p.goods) {
    const late=remaining<0;
    if(late)return {late,met:false,text:'The crew moved on.'};
    const pack=Object.entries(p.goods);
    const missing=pack.some(([key,n])=>(c.bag[key]||0)<n);
    const reserved=!!c.reserved && !missing;
    const load=pack.map(([key,n])=>n+' '+goodNames[key]+' · You have '+(c.bag[key]||0)+'.').join(' ');
    const text='Due '+load+' '+remaining+(remaining===1?' shift left.':' shifts left.')+
      (reserved?' Part of this load is set aside for work or trade.':'');
    return {text,late,met:!missing&&!reserved,reserved,remaining};
  }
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

const meal = c => hard(c) ? 3 : 2;

export function assemblyEntry(s, c) {
  const p = s.pledge;
  if (!p) return null;
  const [id, title] = cases[p.key], who = person(s, id), progress = status(p, c);
  if (c.deceased.includes(id)) return { id: 'assembly', title, site: 'camp', npc: 'home', done: false, campaign: 'Assembly',
    text: progress.text + ' File the case at the household chest.' };
  const repair = progress.late && (s.council || first).support ? ' Bring ' + meal(c) + ' barley to keep your support.' : '';
  return { id: 'assembly', title, text: progress.text + ' Report to ' + who.name + '.' + repair,
    site: who.site, npc: id, done: false, campaign: 'Assembly', ...(p.goods && progress.remaining>0 ? { needs:p.goods } : {}) };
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

const rules='One shift per harvest, craft, finished building, order or exchange you accept. At a stall, count one shift per item. Travel and rest take none.';
function deliver(s,c,npc,progress,title,posted) {
  const { goods, key, strict } = s.pledge;
  const { left, right, both } = supplies[key];
  const outcome=strict?both:Object.hasOwn(goods,left[0])?left[2]:right[2];
  const n=strict?2:1;
  const blocked=progress.reserved?'Keep the goods promised for work or trade.':'';
  const hand=(id,label,votes,reward)=>({
    ...settle(s,c,id,label,outcome,votes,{cost:goods,xp:3,signal:'cheer',reward,disabled:blocked}),
    detail:'Support '+(s.council||first).support+' → '+Math.min(4,(s.council||first).support+votes)+' of 4',
  });
  const next=progress.met?'Choose who gets the wage.':progress.remaining?rules:'Any more work will end the case.';
  const offer=scene('deliver',npc,title,
    (posted?'Leave the delivery at the chest. ':'')+progress.text+' '+next,[
      hand('fee','Deliver · '+3*n+' crowns for you',n,{coin:3*n}),
      hand('share','Deliver · '+3*n+' crowns for the crew',n+1,{}),
      ...(progress.met?[]:[settle(s,c,'withdraw','Withdraw from the case',supplies[key].late,-1)]),
    ]);
  // One handover. Both choices charge these same goods, never the wage.
  return {...offer,delivery:{goods:{...goods},canCraft:progress.remaining>0}};
}

function report(s, c, npc) {
  const [id, title, , , , success, loss] = cases[s.pledge.key], progress = status(s.pledge, c);
  const failure = s.pledge.goods ? supplies[s.pledge.key].late : loss;
  const filed = c.deceased.includes(id) && npc === 'home';
  const personHere = id === npc || filed;
  if (filed && !progress.met) return scene('filed', npc, title, 'The post has closed. ' + progress.text, [
    settle(s, c, 'release', 'Close the case', 'The assembly releases you from your promise.', 0),
  ]);
  if (!personHere && npc !== 'home') return null;
  if (personHere && s.pledge.goods && !progress.late) return deliver(s,c,npc,progress,title,filed);
  if (personHere && progress.met) {
    const n = s.pledge.strict ? 2 : 1;
    return scene('report', npc, title, 'You kept your promise. ' + success, [
      settle(s, c, 'fee', 'Take the agreed wage', success, n, { xp: 3, reward: { coin: 3 * n }, signal: 'cheer' }),
      settle(s, c, 'share', 'Share the wage with the crew', success, n + 1, { xp: 3, signal: 'cheer' }),
    ]);
  }
  const giveUp = settle(s, c, 'withdraw', progress.late ? 'Acknowledge the loss' : 'Withdraw from the case', failure, -1);
  if (personHere && progress.late) return scene('late', npc, title, failure + ' We could use supplies for the next shift.', [
    settle(s, c, 'repair', 'Cover the next crew’s meal', 'The next shift eats on your account.', 0, { cost: { grain: meal(c) } }),
    giveUp,
  ]);
  if (s.pledge.goods) {
    const name=person(s,id).name;
    const next=progress.late?'Speak to '+name+' about the next shift.':
      'Bring the supplies to '+name+'.'+(progress.remaining?' '+rules:' Any more work will end the case.');
    return scene('underway',npc,title,progress.text+' '+next,progress.met?[]:[giveUp]);
  }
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
      Object.keys(ranks).filter(k => ranks[k] < 3).map(rank => option(rank, 'Appoint for ' + rank,
        '+1 ' + rank + (c.lived===1?' · '+rankEffect(rank):''),
        'The assembly seconds a worker to your household.', { apply: a => { a.council.post = rank; } })));
  }
  if (c.day <= council.day) return scene('closed', npc, 'The assembly rises',
    council.result + ' A new case opens on day ' + (council.day + 1) + '.', []);
  const key = select(s, c, council);
  if (!key) return null;
  const [, title, text] = cases[key];
  const terms = c.lived === 1 ? ' You keep the goods until delivery. '+rules+' Withdrawing costs one vote.' :
    ' One shift per gather, catch, trade, craft or build. Travel and rest are free.';
  return scene('hear-' + key, npc, title,
    text + terms + ' Support ' + council.support + '/4.',
    [0, 1, 2].map(i => plan(s, c, key, i)));
}
