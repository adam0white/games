// Keep the errors on the FAIL line so a CI summary includes the cause.
export function phoneFailure(context, errors, reason = null) {
  const unexpected = errors
    .filter(e => !(context.labDown && /human\.adamwhite\.work|Load failed|Failed to fetch|ERR_CONNECTION_REFUSED/.test(e)))
    .filter(e => !(context.boardBad && /\/lab-api\/board\/|status of 401/.test(e)))
    .filter(e => !(context.clubFull && /\/lab-api\/club\/|status of 409/.test(e)))
    .filter(e => !(context.badFrame && /lab check: one bad frame/.test(e)));
  if (!unexpected.length) return reason;
  const detail = unexpected.slice(0, 3).map(e => e.slice(0, 200).replace(/[\r\n]+/g, ' ')).join(' | ');
  return (reason ? reason + ' — ' : '') + 'page errors: ' + detail;
}

// Executed in the page only if round fourteen times out waiting for the Spark card.
export function sparkSnapshot(page = window) {
  const { screen, playing, paused, target } = page.lanternState();
  const game = page.lanternSpark();
  const { seed, t, y, light, hearts, over } = game?.s ?? {};
  return { screen, playing, paused, target, seed, t, y, light, hearts, over, hits: game?.hits };
}
