import { gradient } from '../../../kit/curve.js';

export const CAMPAIGNS = [
  { id: 'bread', title: 'The last sowing', hook: 'Feed the valley without eating next year’s seed.' },
  { id: 'river', title: 'Bell Ferry', hook: 'Find a way across and decide whose land takes the next flood.' },
  { id: 'crown', title: 'The king’s mark', hook: 'Free the witness at the toll fort. Make your brother answer in public or in private.' },
];

// These are personal outcomes. A charter never silently builds, consumes, or destroys a shared asset.
export const ENDINGS = {
  commons: { title: 'The village oven', text: 'The mill bakes for any household that brings a stick of wood. Nobody has to give a name.', gain: { rest: 2 } },
  seed: { title: 'Seed in many hands', text: 'Each farm keeps two kinds of seed. On the first clear day the families swap half their stores.', gain: { harvest: 2 } },
  scales: { title: 'The open scales', text: 'The mill weighs every sack in the yard. Traders pay for the flour. The sweepings go to the hungry.', gain: { trade: 2 } },
  ferries: { title: 'A fleet of six', text: 'The boat crews carry workers for free. The wool merchants pay for the ropes.', gain: { trade: 1, rest: 1 } },
  spans: { title: 'Stone by stone', text: 'The smith trains a crew on each bank. They mark the safe road with white stones.', gain: { craft: 2 } },
  reeds: { title: 'Room for the river', text: 'The low fields take the flood again. The crews keep dry plots open above the waterline.', gain: { harvest: 1, guard: 1 } },
  assembly: { title: 'Thirteen chairs', text: 'Each displaced family sends a speaker to the keep. The thirteen hear complaints every week.', gain: { rest: 1, craft: 1 } },
  compact: { title: 'The private compact', text: 'The crown pays for the lost farms. A household can send a sealed complaint to the keep without a toll.', gain: { trade: 1, guard: 1 } },
  reign: { title: 'A crown on loan', text: 'You take the watch oath. With all four votes you can appoint an adviser. Lose the last vote and your adviser steps down.', gain: { guard: 2 } },
};

const stores = gradient({ half: 2 }, { load: { start: 1.36, limit: 2.55, hard: [1, 4] } });
const modes = { hearth: 0.65, road: 1, winter: 1.4, iron: 1.55 };
export function load(ctx, stage) {
  // A promise asks for one to four ordinary goods. The amount shown is the amount due.
  return Math.round(stores.at(stage, { mode: { load: modes[ctx.difficulty] || 1 } }).load);
}
export const hard = ctx => ctx.difficulty === 'winter' || ctx.difficulty === 'iron';
export const battle = ctx => ctx.difficulty === 'road' || ctx.difficulty === 'iron';

export const option = (key, label, detail, message, effects = {}) =>
  ({ key, label, detail, message, ...effects });

export function finish(key, label, message, effects = {}) {
  const gain = Object.entries(ENDINGS[key].gain).map(([k, v]) => '+' + v + ' ' + k).join(' · ');
  return option(key, label, gain, message, { ending: key, xp: 32, ...effects });
}

// Only IDs and decisions survive. Rebuild the available actions from the current facts on every command.
export function mission(id, stage, npc, title, objective, text, choices) {
  return { id, stage, npc, title, objective, text, choices, campaign: true,
    label: CAMPAIGNS.find(c => c.id === id)?.title || title };
}

export const topic = (id, stage, npc, label, title, text, choices) =>
  ({ id, stage, npc, label, title, text, choices, campaign: false });
