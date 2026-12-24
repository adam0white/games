// Keep the errors on the FAIL line so a CI summary includes the cause.
export function phoneFailure(errors, reason = null) {
  if (!errors.length) return reason;
  const detail = errors.slice(0, 3).map(e => e.slice(0, 200).replace(/[\r\n]+/g, ' ')).join(' | ');
  return (reason ? reason + ' — ' : '') + 'page errors: ' + detail;
}

// WebKit's words for a fetch the page itself cancelled, from the site under test. Playwright cuts a page error at its first
// colon into name and message, here inside "http://", so only name and message together (String(error)) hold the address.
export function cancelledFetch(error, base) {
  const match = /^Fetch API cannot load (http:\/\/\S+) due to access control checks\.$/.exec(String(error).replace('http: /', 'http://'));
  return Boolean(match) && URL.parse(match[1])?.origin === base;
}

// Executed in the page only if round fourteen times out waiting for the Spark card.
export function sparkSnapshot(page = window) {
  const { screen, playing, paused, target } = page.lanternState();
  const game = page.lanternSpark();
  const { seed, t, y, light, hearts, over } = game?.s ?? {};
  return { screen, playing, paused, target, seed, t, y, light, hearts, over, hits: game?.hits };
}
