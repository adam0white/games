export function scoreGame(series, winner) {
  if (winner === null) series.draws++;
  else series.wins[winner]++;
  series.finished = series.game === 5 || series.wins.includes(3);
}

export function nextSeries(previous, groove) {
  const fresh = { game: 1, wins: [0, 0], draws: 0, groove: [0, 0], finished: false };
  if (!previous) return fresh;
  const last = previous.series ?? fresh;
  // The first vote also counts the ordinary game just completed.
  if (!previous.series) scoreGame(last, previous.result.winner);
  return { ...last, game: last.game + 1, wins: [...last.wins], groove: [...groove] };
}

export function extendGroove(groove, x) {
  groove[0] = Math.min(groove[0], x);
  groove[1] = Math.max(groove[1], x);
}
