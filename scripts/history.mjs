export function assertSourceHistory(game, run) {
  run('git', ['merge-base', '--is-ancestor', game.source.commit, 'HEAD']);
}

if (import.meta.main) {
  const { registry, run } = await import('./context.mjs');
  for (const game of registry.games) assertSourceHistory(game, run);
  console.log(`Verified source ancestry for ${registry.games.length} registered games.`);
}
