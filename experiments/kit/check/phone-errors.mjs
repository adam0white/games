// Keep the errors on the FAIL line so a CI summary includes the cause.
export function phoneFailure(errors, reason = null) {
  if (!errors.length) return reason;
  const detail = errors.slice(0, 3).map(e => e.slice(0, 200).replace(/[\r\n]+/g, ' ')).join(' | ');
  return (reason ? reason + ' — ' : '') + 'page errors: ' + detail;
}

// Executed in the page only if round fourteen times out waiting for the Spark card.
export function sparkSnapshot(page = window) {
  const { screen, playing, paused, target } = page.lanternState();
  const game = page.lanternSpark();
  const { seed, t, y, light, hearts, over } = game?.s ?? {};
  return { screen, playing, paused, target, seed, t, y, light, hearts, over, hits: game?.hits };
}
