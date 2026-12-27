import { checkResults } from './lib.mjs';
if (!/^\d+$/.test(process.env.COUNT ?? '') || !/^\d+$/.test(process.env.TOTAL ?? '')) throw new Error('Missing registry count');
const count = Number(process.env.COUNT);
if (!Number.isInteger(count) || count < 0) throw new Error('Invalid affected count');
const total = Number(process.env.TOTAL);
if (!Number.isInteger(total) || total < 0) throw new Error('Invalid registry count');
checkResults({
  tools: process.env.TOOLS, changes: process.env.CHANGES, workers: process.env.WORKERS,
  games: process.env.GAMES, build: process.env.BUILD,
  selectedGames: JSON.parse(process.env.SELECTED_GAMES || '[]'),
  gameOutputs: JSON.parse(process.env.GAME_OUTPUTS || '{}'),
}, count, total);

// A missing selection is a failure. For an unselected job only a skip
// is valid. In particular, an unrelated matrix success cannot hide a
// skipped, cancelled or failed simulation.
for (const name of ['PHONE', 'CINDERHILL']) {
  const required = process.env[name + '_REQUIRED'];
  const result = process.env[name + '_CHECK'];
  if (required !== 'true' && required !== 'false') throw new Error('Missing ' + name + ' check requirement');
  if (result !== (required === 'true' ? 'success' : 'skipped')) throw new Error(name + ' check ' + result);
}
